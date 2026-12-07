"""
Satellite Scan Service
Orchestrates WGS84 field boundary persistence, on-demand Sentinel-2 L2A capture comparison,
quota-preserving scan caching, and ground-truth inspection observation logging.
"""

import logging
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload
from sqlalchemy.orm.attributes import flag_modified

from app.core.config import settings
from app.database.models.farm import Farm, FarmField
from app.database.models.satellite import FieldObservation, SatellitePatch, SatelliteScan
from app.database.models.user import User
from app.modules.equipment.equipment_service import validate_and_save_image
from app.modules.satellite_scan.analyzer import (
    SatelliteThresholds,
    compare_ndvi_captures,
    compute_usable_ndvi,
    has_sufficient_single_capture_usability,
)
from app.modules.satellite_scan.copernicus_client import (
    CaptureBandsResult,
    CaptureCandidate,
    CopernicusClient,
    CopernicusConfigError,
    CopernicusProviderError,
)
from app.modules.satellite_scan.geometry import (
    InvalidFieldBoundaryError,
    compute_grid_spec,
    rasterize_polygon_mask,
    validate_wgs84_polygon,
)

logger = logging.getLogger("agrimind.satellite_scan.service")

SATELLITE_OBSERVATION_PHOTOS_DIR = (
    Path(__file__).resolve().parent.parent.parent.parent / "uploads" / "satellite_observations"
)
SATELLITE_OBSERVATION_PHOTOS_DIR.mkdir(parents=True, exist_ok=True)


def _extract_farm_gps(farm: Farm) -> Tuple[Optional[float], Optional[float]]:
    """Extract saved WGS84 GPS coordinates from farm.boundary_geojson properties."""
    if not farm or not isinstance(farm.boundary_geojson, dict):
        return None, None
    props = farm.boundary_geojson.get("properties")
    if not isinstance(props, dict):
        return None, None
    lat = props.get("latitude")
    lon = props.get("longitude")
    try:
        lat_f = float(lat) if lat is not None else None
        lon_f = float(lon) if lon is not None else None
        if lat_f is not None and lon_f is not None and (-90.0 <= lat_f <= 90.0) and (-180.0 <= lon_f <= 180.0):
            return lat_f, lon_f
    except (TypeError, ValueError):
        pass
    return None, None


class SatelliteScanService:
    @staticmethod
    def get_owned_field(db: Session, field_id: uuid.UUID, user: User) -> Tuple[FarmField, Farm]:
        """
        Retrieve FarmField and enforce strict owner authorization via parent Farm.user_id.
        Raises 404 if field does not exist, 403 if owned by another user.
        """
        field = db.query(FarmField).filter(FarmField.id == field_id).first()
        if field is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Field '{field_id}' was not found.",
            )
        farm = db.query(Farm).filter(Farm.id == field.farm_id).first()
        if farm is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Parent farm for this field was not found.",
            )
        if farm.user_id != user.id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to access or modify this field's satellite data.",
            )
        return field, farm

    @staticmethod
    def get_confirmed_wgs84_boundary(field: FarmField) -> Optional[Dict[str, Any]]:
        """
        Return validated boundary metadata ONLY if field.gps_boundary_geojson holds
        a confirmed WGS84 GeoJSON polygon. Never falls back to Digital Twin local meters.
        """
        raw = getattr(field, "gps_boundary_geojson", None)
        if not raw:
            return None
        try:
            return validate_wgs84_polygon(raw)
        except InvalidFieldBoundaryError:
            return None

    @staticmethod
    def save_field_boundary(
        db: Session,
        field_id: uuid.UUID,
        user: User,
        boundary_geojson: Dict[str, Any],
        boundary_label: Optional[str] = None,
    ) -> Dict[str, Any]:
        """
        Validate and persist a WGS84 GeoJSON polygon boundary for a field.
        Never reads or overwrites Digital Twin local layout coordinates.
        """
        field, farm = SatelliteScanService.get_owned_field(db, field_id, user)
        try:
            validated = validate_wgs84_polygon(boundary_geojson)
        except InvalidFieldBoundaryError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(exc),
            )

        clean_label = boundary_label.strip() if isinstance(boundary_label, str) and boundary_label.strip() else None

        field.gps_boundary_geojson = validated["geojson"]
        field.gps_boundary_hash = validated["boundary_hash"]
        field.gps_boundary_label = clean_label
        flag_modified(field, "gps_boundary_geojson")

        db.commit()
        db.refresh(field)

        return {
            "field_id": field.id,
            "farm_id": farm.id,
            "field_name": field.name,
            "has_confirmed_boundary": True,
            "boundary_geojson": validated["geojson"],
            "boundary_hash": validated["boundary_hash"],
            "boundary_label": field.gps_boundary_label,
            "area_sqm": validated["area_sqm"],
            "area_acres": validated["area_acres"],
            "centroid": validated["centroid"],
            "bbox": list(validated["bbox"]),
        }

    @staticmethod
    def get_last_successful_scan(
        db: Session,
        field_id: uuid.UUID,
        boundary_hash: Optional[str],
    ) -> Optional[SatelliteScan]:
        """
        Retrieve the most recent COMPLETED scan strictly matching the current boundary_hash.
        If the field boundary was edited, old scans with previous hashes are excluded.
        """
        if not boundary_hash:
            return None
        return (
            db.query(SatelliteScan)
            .options(
                joinedload(SatelliteScan.patches).joinedload(SatellitePatch.observations),
                joinedload(SatelliteScan.observations),
            )
            .filter(
                SatelliteScan.field_id == field_id,
                SatelliteScan.boundary_hash == boundary_hash,
                SatelliteScan.status == "COMPLETED",
            )
            .order_by(SatelliteScan.created_at.desc())
            .first()
        )

    @staticmethod
    def get_field_overview(
        db: Session,
        field_id: uuid.UUID,
        user: User,
        copernicus_client: Optional[CopernicusClient] = None,
    ) -> Dict[str, Any]:
        """
        Return field overview including confirmed WGS84 boundary status, last cached scan
        for the current boundary, and whether editing the boundary requires a fresh scan.
        Consumes ZERO Copernicus API quota.
        """
        field, farm = SatelliteScanService.get_owned_field(db, field_id, user)
        farm_lat, farm_lon = _extract_farm_gps(farm)
        client = copernicus_client or CopernicusClient()

        validated = SatelliteScanService.get_confirmed_wgs84_boundary(field)
        has_boundary = validated is not None
        boundary_hash = validated["boundary_hash"] if validated else None

        boundary_meta = None
        if validated:
            boundary_meta = {
                "field_id": field.id,
                "farm_id": farm.id,
                "field_name": field.name,
                "has_confirmed_boundary": True,
                "boundary_geojson": validated["geojson"],
                "boundary_hash": validated["boundary_hash"],
                "boundary_label": getattr(field, "gps_boundary_label", None),
                "area_sqm": validated["area_sqm"],
                "area_acres": validated["area_acres"],
                "centroid": validated["centroid"],
                "bbox": list(validated["bbox"]),
            }
        else:
            boundary_meta = {
                "field_id": field.id,
                "farm_id": farm.id,
                "field_name": field.name,
                "has_confirmed_boundary": False,
            }

        last_scan = SatelliteScanService.get_last_successful_scan(db, field.id, boundary_hash)

        # Detect if an older scan exists for a different boundary hash (boundary was edited)
        any_prior_scan = (
            db.query(SatelliteScan.id)
            .filter(SatelliteScan.field_id == field.id, SatelliteScan.status == "COMPLETED")
            .first()
        )
        requires_fresh_scan = bool(has_boundary and last_scan is None and any_prior_scan is not None)

        return {
            "field_id": field.id,
            "farm_id": farm.id,
            "field_name": field.name,
            "farm_name": farm.name,
            "farm_latitude": farm_lat,
            "farm_longitude": farm_lon,
            "has_confirmed_boundary": has_boundary,
            "boundary": boundary_meta,
            "requires_fresh_scan": requires_fresh_scan,
            "last_successful_scan": last_scan,
            "latest_attempt": None,
            "default_thresholds": SatelliteThresholds().to_dict(),
            "copernicus_configured": client.is_configured(),
        }

    @staticmethod
    def get_scan_by_id(
        db: Session,
        field_id: uuid.UUID,
        scan_id: uuid.UUID,
        user: User,
    ) -> SatelliteScan:
        """Open a saved scan without calling Copernicus."""
        SatelliteScanService.get_owned_field(db, field_id, user)
        scan = (
            db.query(SatelliteScan)
            .options(
                joinedload(SatelliteScan.patches).joinedload(SatellitePatch.observations),
                joinedload(SatelliteScan.observations),
            )
            .filter(SatelliteScan.id == scan_id, SatelliteScan.field_id == field_id)
            .first()
        )
        if scan is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Satellite scan '{scan_id}' was not found for this field.",
            )
        return scan

    @staticmethod
    def _find_cached_pair_scan(
        db: Session,
        field_id: uuid.UUID,
        boundary_hash: str,
        latest_capture_id: str,
        previous_capture_id: str,
        thresholds: SatelliteThresholds,
    ) -> Optional[SatelliteScan]:
        """Check if a completed scan already exists for this exact boundary & capture pair & thresholds."""
        scans = (
            db.query(SatelliteScan)
            .options(
                joinedload(SatelliteScan.patches).joinedload(SatellitePatch.observations),
                joinedload(SatelliteScan.observations),
            )
            .filter(
                SatelliteScan.field_id == field_id,
                SatelliteScan.boundary_hash == boundary_hash,
                SatelliteScan.latest_capture_id == latest_capture_id,
                SatelliteScan.previous_capture_id == previous_capture_id,
                SatelliteScan.status == "COMPLETED",
            )
            .order_by(SatelliteScan.created_at.desc())
            .all()
        )
        target_drop = round(thresholds.ndvi_drop_threshold, 4)
        target_min_px = int(thresholds.min_patch_pixels)
        for s in scans:
            t_used = s.thresholds_used or {}
            if (
                round(float(t_used.get("ndvi_drop_threshold", -1)), 4) == target_drop
                and int(t_used.get("min_patch_pixels", -1)) == target_min_px
            ):
                return s
        return None

    @staticmethod
    def run_satellite_scan(
        db: Session,
        field_id: uuid.UUID,
        user: User,
        thresholds: Optional[SatelliteThresholds] = None,
        force_refresh: bool = False,
        copernicus_client: Optional[CopernicusClient] = None,
    ) -> Dict[str, Any]:
        """
        Run an on-demand Sentinel-2 L2A comparison for a field's confirmed WGS84 boundary.
        Caches results by (field_id, boundary_hash, latest_capture, previous_capture) so repeated
        checks do not consume extra Copernicus Processing API quota.
        """
        field, farm = SatelliteScanService.get_owned_field(db, field_id, user)
        validated = SatelliteScanService.get_confirmed_wgs84_boundary(field)
        if validated is None:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Field boundary is missing or unconfirmed. Please draw and save the real field boundary on the map first.",
            )

        cfg = thresholds or SatelliteThresholds()
        boundary_geojson = validated["geojson"]
        boundary_hash = validated["boundary_hash"]
        bbox = validated["bbox"]
        client = copernicus_client or CopernicusClient()

        last_successful = SatelliteScanService.get_last_successful_scan(db, field.id, boundary_hash)

        if not client.is_configured():
            return {
                "outcome": "PROVIDER_ERROR",
                "message": (
                    "Copernicus Data Space credentials are not configured on the backend. "
                    "Add COPERNICUS_CLIENT_ID and COPERNICUS_CLIENT_SECRET to backend/.env to run real satellite scans."
                ),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        end_dt = datetime.now(timezone.utc)
        start_dt = end_dt - timedelta(days=cfg.lookback_days)

        try:
            candidates = client.search_captures(
                polygon_geojson=boundary_geojson,
                start_dt=start_dt,
                end_dt=end_dt,
                max_cloud_cover_pct=cfg.max_scene_cloud_pct,
            )
        except (CopernicusConfigError, CopernicusProviderError) as exc:
            return {
                "outcome": "PROVIDER_ERROR",
                "message": str(exc),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        if len(candidates) < 2:
            return {
                "outcome": "INADEQUATE_CLEAR_IMAGERY",
                "message": (
                    f"Found only {len(candidates)} low-cloud Sentinel-2 L2A capture(s) in the last "
                    f"{cfg.lookback_days} days (at least 2 separate dates are required to compare greenness)."
                ),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        same_thresholds = False
        if last_successful and last_successful.thresholds_used:
            last_t = last_successful.thresholds_used
            same_thresholds = (
                round(float(last_t.get("ndvi_drop_threshold", -1)), 4) == round(cfg.ndvi_drop_threshold, 4)
                and int(last_t.get("min_patch_pixels", -1)) == int(cfg.min_patch_pixels)
            )

        # Check cache before calling Process API strictly by Catalog capture_id (never calendar date alone)
        if not force_refresh and last_successful and last_successful.latest_capture_id and same_thresholds:
            newest_cand = candidates[0]
            if newest_cand.capture_id == last_successful.latest_capture_id:
                last_successful.is_cached_result = True
                return {
                    "outcome": "CACHED_HIT",
                    "message": (
                        f"Loaded cached comparison for {last_successful.previous_capture_date.strftime('%Y-%m-%d')} "
                        f"vs {last_successful.latest_capture_date.strftime('%Y-%m-%d')} (no extra Copernicus quota used)."
                    ),
                    "scan": last_successful,
                    "last_successful_scan": last_successful,
                }

        grid_spec = compute_grid_spec(bbox, target_resolution_m=cfg.resolution_m)
        width = int(grid_spec["width"])
        height = int(grid_spec["height"])
        in_field_mask = rasterize_polygon_mask(boundary_geojson, bbox, width, height)

        if int(in_field_mask.sum()) < cfg.min_usable_pixels:
            return {
                "outcome": "INSUFFICIENT_USABLE_PIXELS",
                "message": (
                    f"Drawn field geometry contains only {int(in_field_mask.sum())} grid pixels at "
                    f"{cfg.resolution_m}m resolution (minimum {cfg.min_usable_pixels} required)."
                ),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        # Cache fetched bands & verified scene metadata strictly by unique Catalog capture_id
        fetched_captures: Dict[str, CaptureBandsResult] = {}

        def get_capture_result(cand: CaptureCandidate) -> CaptureBandsResult:
            if cand.capture_id not in fetched_captures:
                res = client.fetch_capture_bands(
                    polygon_geojson=boundary_geojson,
                    bbox=bbox,
                    width=width,
                    height=height,
                    capture=cand,
                )
                if not isinstance(res, CaptureBandsResult):
                    res = CaptureBandsResult(
                        bands=res,
                        scene_metadata={
                            "expected_capture_id": cand.capture_id,
                            "verified_capture_datetime": cand.capture_datetime.astimezone(timezone.utc).isoformat(),
                            "verified_capture_date": cand.capture_date_str,
                        },
                    )
                fetched_captures[cand.capture_id] = res
            return fetched_captures[cand.capture_id]

        # Select latest usable capture and earlier usable capture
        latest_cand: Optional[CaptureCandidate] = None
        latest_idx = -1

        try:
            for idx, cand in enumerate(candidates[:-1]):
                # If earlier candidates were cloudy and we reach the already-cached latest capture, return cached scan
                if (
                    not force_refresh
                    and last_successful
                    and same_thresholds
                    and cand.capture_id == last_successful.latest_capture_id
                ):
                    last_successful.is_cached_result = True
                    return {
                        "outcome": "CACHED_HIT",
                        "message": (
                            f"Loaded cached comparison for {last_successful.previous_capture_date.strftime('%Y-%m-%d')} "
                            f"vs {last_successful.latest_capture_date.strftime('%Y-%m-%d')} (no extra Copernicus quota used)."
                        ),
                        "scan": last_successful,
                        "last_successful_scan": last_successful,
                    }

                res_curr = get_capture_result(cand)
                _, usable_curr = compute_usable_ndvi(res_curr.bands, in_field_mask)
                if has_sufficient_single_capture_usability(usable_curr, in_field_mask, cfg):
                    latest_cand = cand
                    latest_idx = idx
                    break

            if latest_cand is None:
                return {
                    "outcome": "INSUFFICIENT_USABLE_PIXELS",
                    "message": (
                        "Clouds or cloud shadows covered too much of the field in recent Sentinel-2 captures. "
                        "Try expanding the lookback window or scanning again after the next clear overpass."
                    ),
                    "scan": None,
                    "last_successful_scan": last_successful,
                }

            chosen_pair: Optional[Tuple[CaptureCandidate, CaptureCandidate, Dict[str, Any]]] = None
            for prev_cand in candidates[latest_idx + 1 :]:
                date_gap = (latest_cand.capture_datetime.date() - prev_cand.capture_datetime.date()).days
                if date_gap < cfg.min_capture_gap_days:
                    continue

                # Check pair cache BEFORE calling Process API for prev_cand
                if not force_refresh:
                    cached = SatelliteScanService._find_cached_pair_scan(
                        db,
                        field.id,
                        boundary_hash,
                        latest_cand.capture_id,
                        prev_cand.capture_id,
                        cfg,
                    )
                    if cached is not None:
                        cached.is_cached_result = True
                        return {
                            "outcome": "CACHED_HIT",
                            "message": (
                                f"Loaded cached comparison for {prev_cand.capture_date_str} vs "
                                f"{latest_cand.capture_date_str} (no extra Copernicus quota used)."
                            ),
                            "scan": cached,
                            "last_successful_scan": cached,
                        }

                res_prev = get_capture_result(prev_cand)
                res_latest = get_capture_result(latest_cand)
                comparison = compare_ndvi_captures(
                    bands_previous=res_prev.bands,
                    bands_latest=res_latest.bands,
                    in_field_mask=in_field_mask,
                    grid_spec=grid_spec,
                    thresholds=cfg,
                )
                if comparison["status"] == "COMPLETED":
                    comparison["verified_scenes"] = {
                        "latest": res_latest.scene_metadata,
                        "previous": res_prev.scene_metadata,
                    }
                    chosen_pair = (latest_cand, prev_cand, comparison)
                    break

        except (CopernicusConfigError, CopernicusProviderError) as exc:
            return {
                "outcome": "PROVIDER_ERROR",
                "message": str(exc),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        if chosen_pair is None:
            return {
                "outcome": "INSUFFICIENT_USABLE_PIXELS",
                "message": (
                    f"Latest clear capture ({latest_cand.capture_date_str}) was usable, but no earlier capture "
                    "had enough mutually cloud-free pixels inside the field for a valid comparison."
                ),
                "scan": None,
                "last_successful_scan": last_successful,
            }

        latest_sel, prev_sel, comp = chosen_pair

        verified_scenes = comp.get("verified_scenes") or {}
        latest_meta = verified_scenes.get("latest") or {}
        prev_meta = verified_scenes.get("previous") or {}

        latest_dt_final = latest_sel.capture_datetime
        if latest_meta.get("verified_capture_datetime"):
            latest_dt_final = datetime.fromisoformat(latest_meta["verified_capture_datetime"])

        prev_dt_final = prev_sel.capture_datetime
        if prev_meta.get("verified_capture_datetime"):
            prev_dt_final = datetime.fromisoformat(prev_meta["verified_capture_datetime"])

        persisted_grid_meta = dict(grid_spec)
        if verified_scenes:
            persisted_grid_meta["verified_scenes"] = verified_scenes
        persisted_grid_meta["capture_coverage"] = {
            "previous_usable_coverage_pct": comp.get("previous_usable_coverage_pct"),
            "latest_usable_coverage_pct": comp.get("latest_usable_coverage_pct"),
            "joint_usable_coverage_pct": comp.get("usable_coverage_pct"),
        }

        # Persist completed scan + patches atomically
        scan_rec = SatelliteScan(
            id=uuid.uuid4(),
            field_id=field.id,
            farm_id=farm.id,
            user_id=user.id,
            boundary_hash=boundary_hash,
            boundary_geojson=boundary_geojson,
            status="COMPLETED",
            status_message=comp["status_message"],
            latest_capture_id=latest_sel.capture_id,
            latest_capture_date=latest_dt_final,
            latest_cloud_cover_pct=latest_sel.cloud_cover_pct,
            previous_capture_id=prev_sel.capture_id,
            previous_capture_date=prev_dt_final,
            previous_cloud_cover_pct=prev_sel.cloud_cover_pct,
            usable_pixel_count=comp["usable_pixel_count"],
            total_field_pixel_count=comp["total_field_pixel_count"],
            usable_coverage_pct=comp["usable_coverage_pct"],
            mean_ndvi_latest=comp["mean_ndvi_latest"],
            mean_ndvi_previous=comp["mean_ndvi_previous"],
            mean_ndvi_delta=comp["mean_ndvi_delta"],
            thresholds_used=cfg.to_dict(),
            grid_metadata=persisted_grid_meta,
            is_cached_result=False,
        )
        db.add(scan_rec)
        db.flush()

        for p_data in comp["patches"]:
            patch_rec = SatellitePatch(
                id=uuid.uuid4(),
                scan_id=scan_rec.id,
                field_id=field.id,
                patch_index=p_data["patch_index"],
                label=p_data["label"],
                geometry_geojson=p_data["geometry_geojson"],
                centroid_lat=p_data["centroid_lat"],
                centroid_lon=p_data["centroid_lon"],
                pixel_count=p_data["pixel_count"],
                area_sqm=p_data["area_sqm"],
                mean_ndvi_previous=p_data["mean_ndvi_previous"],
                mean_ndvi_latest=p_data["mean_ndvi_latest"],
                mean_ndvi_drop=p_data["mean_ndvi_drop"],
                max_ndvi_drop=p_data["max_ndvi_drop"],
                severity=p_data["severity"],
                prompt_message=p_data["prompt_message"],
            )
            db.add(patch_rec)

        db.commit()
        persisted = SatelliteScanService.get_scan_by_id(db, field.id, scan_rec.id, user)
        outcome = "COMPLETED" if len(persisted.patches) > 0 else "NO_PATCHES_FLAGGED"

        return {
            "outcome": outcome,
            "message": persisted.status_message or "Satellite comparison completed.",
            "scan": persisted,
            "last_successful_scan": persisted,
        }

    @staticmethod
    def create_observation(
        db: Session,
        field_id: uuid.UUID,
        scan_id: uuid.UUID,
        user: User,
        note: str,
        patch_id: Optional[uuid.UUID] = None,
        photo_file: Optional[UploadFile] = None,
    ) -> FieldObservation:
        """
        Save a farmer's ground-truth inspection observation (with optional photo upload)
        linked to an owned field, scan, and optionally a highlighted spot/patch.
        """
        field, _ = SatelliteScanService.get_owned_field(db, field_id, user)
        scan = (
            db.query(SatelliteScan)
            .filter(SatelliteScan.id == scan_id, SatelliteScan.field_id == field.id)
            .first()
        )
        if scan is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Satellite scan was not found for this field.",
            )

        if patch_id is not None:
            patch = (
                db.query(SatellitePatch)
                .filter(SatellitePatch.id == patch_id, SatellitePatch.scan_id == scan.id)
                .first()
            )
            if patch is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Selected inspection patch does not belong to this scan.",
                )

        clean_note = (note or "").strip()
        if not clean_note:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Observation note cannot be empty.",
            )

        saved_filename: Optional[str] = None
        if photo_file is not None and photo_file.filename:
            raw_bytes = photo_file.file.read()
            try:
                saved_filename = validate_and_save_image(
                    file_bytes=raw_bytes,
                    original_filename=photo_file.filename,
                    target_dir=SATELLITE_OBSERVATION_PHOTOS_DIR,
                    content_type=photo_file.content_type,
                )
            except ValueError as exc:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=str(exc),
                )

        obs = FieldObservation(
            id=uuid.uuid4(),
            patch_id=patch_id,
            scan_id=scan.id,
            field_id=field.id,
            user_id=user.id,
            note=clean_note,
            photo_filename=saved_filename,
            observed_at=datetime.now(timezone.utc),
        )
        db.add(obs)
        db.commit()
        db.refresh(obs)
        return obs

    @staticmethod
    def list_field_observations(
        db: Session,
        field_id: uuid.UUID,
        user: User,
    ) -> List[FieldObservation]:
        """List all farmer inspection observations for an owned field."""
        field, _ = SatelliteScanService.get_owned_field(db, field_id, user)
        return (
            db.query(FieldObservation)
            .filter(FieldObservation.field_id == field.id)
            .order_by(FieldObservation.observed_at.desc())
            .all()
        )

    @staticmethod
    def get_observation_photo_path(
        db: Session,
        observation_id: uuid.UUID,
        user: User,
    ) -> Path:
        """
        Return local path for an observation's photo ONLY after verifying that the authenticated
        user owns the parent farm/field.
        """
        obs = db.query(FieldObservation).filter(FieldObservation.id == observation_id).first()
        if obs is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Observation record was not found.",
            )
        # Strict field/farm ownership check
        SatelliteScanService.get_owned_field(db, obs.field_id, user)

        if not obs.photo_filename:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No photo was attached to this observation.",
            )

        safe_name = Path(obs.photo_filename).name
        file_path = SATELLITE_OBSERVATION_PHOTOS_DIR / safe_name
        if not file_path.is_file():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Observation photo file is missing from storage.",
            )
        return file_path
