import uuid
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, File, Form, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.dependencies import get_current_user
from app.database.connection import get_db
from app.database.models.user import User
from app.modules.digital_twin.schemas import ApiResponse
from app.modules.satellite_scan.analyzer import SatelliteThresholds
from app.modules.satellite_scan.schemas import (
    BoundaryMetadataResponse,
    BoundarySaveRequest,
    FieldSatelliteOverviewResponse,
    ObservationResponse,
    RunScanOutcomeResponse,
    SatellitePatchResponse,
    SatelliteScanResponse,
    SatelliteScanRunRequest,
)
from app.modules.satellite_scan.service import SatelliteScanService

router = APIRouter(prefix="/satellite-scan", tags=["Satellite Scan (Sentinel-2 L2A)"])


def _serialize_observation(obs) -> ObservationResponse:
    has_photo = bool(obs.photo_filename)
    photo_url = f"/satellite-scan/observations/{obs.id}/photo" if has_photo else None
    return ObservationResponse(
        id=obs.id,
        patch_id=obs.patch_id,
        scan_id=obs.scan_id,
        field_id=obs.field_id,
        note=obs.note,
        photo_url=photo_url,
        has_photo=has_photo,
        observed_at=obs.observed_at,
        created_at=obs.created_at,
    )


def _serialize_patch(patch) -> SatellitePatchResponse:
    obs_list = [_serialize_observation(o) for o in (patch.observations or [])]
    return SatellitePatchResponse(
        id=patch.id,
        scan_id=patch.scan_id,
        field_id=patch.field_id,
        patch_index=patch.patch_index,
        label=patch.label,
        geometry_geojson=patch.geometry_geojson,
        centroid_lat=float(patch.centroid_lat),
        centroid_lon=float(patch.centroid_lon),
        pixel_count=patch.pixel_count,
        area_sqm=float(patch.area_sqm),
        mean_ndvi_previous=float(patch.mean_ndvi_previous),
        mean_ndvi_latest=float(patch.mean_ndvi_latest),
        mean_ndvi_drop=float(patch.mean_ndvi_drop),
        max_ndvi_drop=float(patch.max_ndvi_drop),
        severity=patch.severity,
        prompt_message=patch.prompt_message,
        observations=obs_list,
    )


def _to_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _serialize_scan(scan) -> Optional[SatelliteScanResponse]:
    if scan is None:
        return None
    return SatelliteScanResponse(
        id=scan.id,
        field_id=scan.field_id,
        farm_id=scan.farm_id,
        boundary_hash=scan.boundary_hash,
        boundary_geojson=scan.boundary_geojson,
        status=scan.status,
        status_message=scan.status_message,
        latest_capture_id=scan.latest_capture_id,
        latest_capture_date=_to_utc(scan.latest_capture_date),
        latest_cloud_cover_pct=float(scan.latest_cloud_cover_pct) if scan.latest_cloud_cover_pct is not None else None,
        previous_capture_id=scan.previous_capture_id,
        previous_capture_date=_to_utc(scan.previous_capture_date),
        previous_cloud_cover_pct=float(scan.previous_cloud_cover_pct) if scan.previous_cloud_cover_pct is not None else None,
        usable_pixel_count=scan.usable_pixel_count,
        total_field_pixel_count=scan.total_field_pixel_count,
        usable_coverage_pct=float(scan.usable_coverage_pct),
        mean_ndvi_latest=float(scan.mean_ndvi_latest) if scan.mean_ndvi_latest is not None else None,
        mean_ndvi_previous=float(scan.mean_ndvi_previous) if scan.mean_ndvi_previous is not None else None,
        mean_ndvi_delta=float(scan.mean_ndvi_delta) if scan.mean_ndvi_delta is not None else None,
        thresholds_used=scan.thresholds_used,
        grid_metadata=scan.grid_metadata,
        is_cached_result=bool(scan.is_cached_result),
        provider_name=scan.provider_name,
        patches=[_serialize_patch(p) for p in (scan.patches or [])],
        observations=[_serialize_observation(o) for o in (scan.observations or [])],
        created_at=scan.created_at,
    )


@router.get(
    "/fields/{field_id}",
    response_model=ApiResponse[FieldSatelliteOverviewResponse],
    summary="Retrieve field WGS84 boundary and last cached satellite comparison",
)
def get_field_satellite_overview(
    field_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    overview = SatelliteScanService.get_field_overview(db=db, field_id=field_id, user=current_user)
    payload = FieldSatelliteOverviewResponse(
        field_id=overview["field_id"],
        farm_id=overview["farm_id"],
        field_name=overview["field_name"],
        farm_name=overview["farm_name"],
        farm_latitude=overview["farm_latitude"],
        farm_longitude=overview["farm_longitude"],
        has_confirmed_boundary=overview["has_confirmed_boundary"],
        boundary=BoundaryMetadataResponse(**overview["boundary"]) if overview["boundary"] else None,
        requires_fresh_scan=overview["requires_fresh_scan"],
        last_successful_scan=_serialize_scan(overview["last_successful_scan"]),
        latest_attempt=_serialize_scan(overview["latest_attempt"]),
        default_thresholds=overview["default_thresholds"],
        copernicus_configured=overview["copernicus_configured"],
    )
    return ApiResponse(data=payload, message="Satellite field overview loaded.")


@router.put(
    "/fields/{field_id}/boundary",
    response_model=ApiResponse[BoundaryMetadataResponse],
    summary="Validate and save confirmed WGS84 GeoJSON field boundary",
)
def save_field_boundary(
    field_id: uuid.UUID,
    req: BoundarySaveRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    saved = SatelliteScanService.save_field_boundary(
        db=db,
        field_id=field_id,
        user=current_user,
        boundary_geojson=req.boundary_geojson,
        boundary_label=req.boundary_label,
    )
    return ApiResponse(
        data=BoundaryMetadataResponse(**saved),
        message="Field WGS84 boundary validated and saved.",
    )


@router.post(
    "/fields/{field_id}/scans",
    response_model=ApiResponse[RunScanOutcomeResponse],
    summary="Run or load cached Sentinel-2 L2A greenness comparison for a field",
)
def run_field_satellite_scan(
    field_id: uuid.UUID,
    req: Optional[SatelliteScanRunRequest] = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    defaults = SatelliteThresholds()
    if req is not None:
        if req.lookback_days is not None:
            defaults.lookback_days = req.lookback_days
        if req.max_scene_cloud_pct is not None:
            defaults.max_scene_cloud_pct = req.max_scene_cloud_pct
        if req.ndvi_drop_threshold is not None:
            defaults.ndvi_drop_threshold = req.ndvi_drop_threshold
        if req.min_patch_pixels is not None:
            defaults.min_patch_pixels = req.min_patch_pixels

    result = SatelliteScanService.run_satellite_scan(
        db=db,
        field_id=field_id,
        user=current_user,
        thresholds=defaults,
        force_refresh=bool(req.force_refresh) if req is not None else False,
    )

    payload = RunScanOutcomeResponse(
        outcome=result["outcome"],
        message=result["message"],
        scan=_serialize_scan(result["scan"]),
        last_successful_scan=_serialize_scan(result["last_successful_scan"]),
    )
    return ApiResponse(data=payload, message=result["message"])


@router.get(
    "/fields/{field_id}/scans/{scan_id}",
    response_model=ApiResponse[SatelliteScanResponse],
    summary="Retrieve a saved satellite scan without consuming Copernicus quota",
)
def get_saved_satellite_scan(
    field_id: uuid.UUID,
    scan_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    scan = SatelliteScanService.get_scan_by_id(db=db, field_id=field_id, scan_id=scan_id, user=current_user)
    return ApiResponse(data=_serialize_scan(scan), message="Saved satellite scan loaded.")


@router.post(
    "/fields/{field_id}/scans/{scan_id}/observations",
    response_model=ApiResponse[ObservationResponse],
    status_code=status.HTTP_201_CREATED,
    summary="Record farmer's field inspection observation with note and optional photo",
)
def create_field_observation(
    field_id: uuid.UUID,
    scan_id: uuid.UUID,
    note: str = Form(..., min_length=1, max_length=2000),
    patch_id: Optional[uuid.UUID] = Form(default=None),
    photo: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    obs = SatelliteScanService.create_observation(
        db=db,
        field_id=field_id,
        scan_id=scan_id,
        user=current_user,
        note=note,
        patch_id=patch_id,
        photo_file=photo,
    )
    return ApiResponse(
        data=_serialize_observation(obs),
        message="Field inspection observation saved.",
    )


@router.get(
    "/fields/{field_id}/observations",
    response_model=ApiResponse[List[ObservationResponse]],
    summary="List recorded ground-truth observations for a field",
)
def list_field_observations(
    field_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    observations = SatelliteScanService.list_field_observations(db=db, field_id=field_id, user=current_user)
    return ApiResponse(
        data=[_serialize_observation(o) for o in observations],
        message=f"Retrieved {len(observations)} observation(s).",
    )


@router.get(
    "/observations/{observation_id}/photo",
    summary="Retrieve observation inspection photo (owner-authorized only)",
)
def get_observation_photo(
    observation_id: uuid.UUID,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    file_path = SatelliteScanService.get_observation_photo_path(
        db=db,
        observation_id=observation_id,
        user=current_user,
    )
    ext = file_path.suffix.lower()
    media_type = "image/png" if ext == ".png" else ("image/jpeg" if ext in [".jpg", ".jpeg"] else "image/webp")
    return FileResponse(
        path=str(file_path),
        media_type=media_type,
        headers={"X-Content-Type-Options": "nosniff"},
    )
