"""
Sentinel-2 L2A NDVI Comparison & Greenness Drop Patch Detector

Configurable Defaults (via Settings or overrides):
- lookback_days = 90
- max_scene_cloud_pct = 35.0
- min_usable_coverage_pct = 50.0
- min_usable_pixels = 15
- ndvi_drop_threshold = 0.15  (previous NDVI - latest NDVI >= 0.15)
- min_baseline_ndvi = 0.20    (ignore non-vegetated bare soil noise)
- min_patch_pixels = 3        (filter out isolated 1-2 pixel noise spikes)
- max_patches = 10
- resolution_m = 10.0         (native Sentinel-2 10m resolution)
"""

from dataclasses import dataclass, asdict
from typing import Any, Dict, List, Optional, Tuple
import numpy as np
from scipy import ndimage

from app.core.config import settings
from app.modules.satellite_scan.geometry import pixels_to_polygon_geojson


# Sentinel-2 L2A Scene Classification Layer (SCL) classes excluded from comparison:
# 0: No Data, 1: Saturated/Defective, 2: Dark/Cast Shadows, 3: Cloud Shadows,
# 8: Cloud Medium Prob, 9: Cloud High Prob, 10: Thin Cirrus, 11: Snow/Ice
EXCLUDED_SCL_CLASSES = np.array([0, 1, 2, 3, 8, 9, 10, 11], dtype=np.int32)

PATCH_INSPECTION_MESSAGE = "This patch looks less green than in the previous image. Check here first."


@dataclass
class SatelliteThresholds:
    lookback_days: int = settings.SATELLITE_LOOKBACK_DAYS
    max_scene_cloud_pct: float = settings.SATELLITE_MAX_SCENE_CLOUD_PCT
    min_usable_coverage_pct: float = settings.SATELLITE_MIN_USABLE_COVERAGE_PCT
    min_usable_pixels: int = settings.SATELLITE_MIN_USABLE_PIXELS
    ndvi_drop_threshold: float = settings.SATELLITE_NDVI_DROP_THRESHOLD
    min_baseline_ndvi: float = settings.SATELLITE_MIN_BASELINE_NDVI
    min_patch_pixels: int = settings.SATELLITE_MIN_PATCH_PIXELS
    max_patches: int = settings.SATELLITE_MAX_PATCHES
    resolution_m: float = settings.SATELLITE_RESOLUTION_M
    min_capture_gap_days: int = settings.SATELLITE_MIN_CAPTURE_GAP_DAYS

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def compute_usable_ndvi(
    bands: np.ndarray,
    in_field_mask: np.ndarray,
) -> Tuple[np.ndarray, np.ndarray]:
    """
    Compute per-pixel NDVI and boolean usability mask for a single capture date.

    Args:
        bands: FLOAT32 array (H, W, 4) -> [B04, B08, SCL, dataMask]
        in_field_mask: boolean array (H, W) strictly marking pixels inside field polygon

    Returns:
        ndvi: float32 array (H, W) with NaN outside usable pixels
        usable_mask: boolean array (H, W)
    """
    b04 = bands[:, :, 0].astype(np.float64)
    b08 = bands[:, :, 1].astype(np.float64)
    scl = np.rint(np.nan_to_num(bands[:, :, 2], nan=0.0)).astype(np.int32)
    data_mask = bands[:, :, 3]

    finite_bands = np.isfinite(b04) & np.isfinite(b08)
    valid_denom = (b08 + b04) > 1e-6
    not_cloud_or_invalid = ~np.isin(scl, EXCLUDED_SCL_CLASSES)
    valid_datamask = data_mask > 0.5

    usable_mask = in_field_mask & valid_datamask & finite_bands & valid_denom & not_cloud_or_invalid

    ndvi = np.full(in_field_mask.shape, np.nan, dtype=np.float64)
    denom = np.where(usable_mask, b08 + b04, 1.0)
    raw_ndvi = np.where(usable_mask, (b08 - b04) / denom, np.nan)
    ndvi = np.clip(raw_ndvi, -1.0, 1.0)
    return ndvi, usable_mask


def has_sufficient_single_capture_usability(
    usable_mask: np.ndarray,
    in_field_mask: np.ndarray,
    thresholds: SatelliteThresholds,
) -> bool:
    """Check whether a single capture has enough cloud-free pixels inside the field polygon."""
    total_in_field = int(np.sum(in_field_mask))
    if total_in_field <= 0:
        return False
    usable_count = int(np.sum(usable_mask))
    coverage_pct = (usable_count / total_in_field) * 100.0
    return usable_count >= thresholds.min_usable_pixels and coverage_pct >= thresholds.min_usable_coverage_pct


def compare_ndvi_captures(
    bands_previous: np.ndarray,
    bands_latest: np.ndarray,
    in_field_mask: np.ndarray,
    grid_spec: Dict[str, Any],
    thresholds: Optional[SatelliteThresholds] = None,
) -> Dict[str, Any]:
    """
    Compare an earlier capture and a newer capture on the exact same pixel grid.
    Excludes clouds, shadows, and invalid pixels on BOTH dates so only mutually usable
    in-field pixels are compared. Clusters meaningful NDVI drops and filters noisy pixels.
    """
    cfg = thresholds or SatelliteThresholds()
    bbox = tuple(grid_spec["bbox"])
    width = int(grid_spec["width"])
    height = int(grid_spec["height"])
    pixel_area_sqm = float(grid_spec["pixel_area_sqm"])

    ndvi_prev, usable_prev = compute_usable_ndvi(bands_previous, in_field_mask)
    ndvi_latest, usable_latest = compute_usable_ndvi(bands_latest, in_field_mask)

    total_field_pixels = int(np.sum(in_field_mask))
    prev_usable_pct = (
        round((int(np.sum(usable_prev)) / total_field_pixels) * 100.0, 2)
        if total_field_pixels > 0
        else 0.0
    )
    latest_usable_pct = (
        round((int(np.sum(usable_latest)) / total_field_pixels) * 100.0, 2)
        if total_field_pixels > 0
        else 0.0
    )
    joint_usable = usable_prev & usable_latest
    usable_pixel_count = int(np.sum(joint_usable))
    usable_coverage_pct = (
        round((usable_pixel_count / total_field_pixels) * 100.0, 2)
        if total_field_pixels > 0
        else 0.0
    )

    if (
        total_field_pixels == 0
        or usable_pixel_count < cfg.min_usable_pixels
        or usable_coverage_pct < cfg.min_usable_coverage_pct
    ):
        return {
            "status": "INSUFFICIENT_USABLE_PIXELS",
            "status_message": (
                f"Only {usable_pixel_count} usable cloud-free in-field pixels "
                f"({usable_coverage_pct:.1f}% of the field) were clear on both capture dates "
                f"(minimum {cfg.min_usable_pixels} pixels and {cfg.min_usable_coverage_pct:.0f}% coverage required)."
            ),
            "usable_pixel_count": usable_pixel_count,
            "total_field_pixel_count": total_field_pixels,
            "usable_coverage_pct": usable_coverage_pct,
            "previous_usable_coverage_pct": prev_usable_pct,
            "latest_usable_coverage_pct": latest_usable_pct,
            "mean_ndvi_previous": None,
            "mean_ndvi_latest": None,
            "mean_ndvi_delta": None,
            "patches": [],
        }

    mean_prev = float(np.mean(ndvi_prev[joint_usable]))
    mean_latest = float(np.mean(ndvi_latest[joint_usable]))
    mean_delta = mean_latest - mean_prev

    # Positive drop value means NDVI decreased (less green now than in previous image)
    ndvi_drop_map = np.where(joint_usable, ndvi_prev - ndvi_latest, 0.0)

    flagged_pixels = (
        joint_usable
        & (ndvi_prev >= cfg.min_baseline_ndvi)
        & (ndvi_drop_map >= cfg.ndvi_drop_threshold)
    )

    # Connected component clustering (8-connectivity groups adjacent rows/diagonals into coherent patches)
    structure = np.ones((3, 3), dtype=np.int32)
    labeled_array, num_features = ndimage.label(flagged_pixels, structure=structure)

    min_lon, min_lat, max_lon, max_lat = bbox
    raw_patches: List[Dict[str, Any]] = []

    for comp_id in range(1, num_features + 1):
        rows, cols = np.where(labeled_array == comp_id)
        pixel_count = int(len(rows))

        # Filter isolated noisy pixels below min_patch_pixels
        if pixel_count < cfg.min_patch_pixels:
            continue

        comp_drops = ndvi_drop_map[rows, cols]
        comp_prev = ndvi_prev[rows, cols]
        comp_latest = ndvi_latest[rows, cols]

        mean_drop = float(np.mean(comp_drops))
        max_drop = float(np.max(comp_drops))
        comp_mean_prev = float(np.mean(comp_prev))
        comp_mean_latest = float(np.mean(comp_latest))

        # Compute centroid in WGS84
        lon_centers = min_lon + ((cols + 0.5) / width) * (max_lon - min_lon)
        lat_centers = max_lat - ((rows + 0.5) / height) * (max_lat - min_lat)
        centroid_lon = round(float(np.mean(lon_centers)), 7)
        centroid_lat = round(float(np.mean(lat_centers)), 7)

        pixel_list = [(int(r), int(c)) for r, c in zip(rows, cols)]
        patch_geom = pixels_to_polygon_geojson(pixel_list, bbox, width, height)

        severity = "HIGH" if mean_drop >= (cfg.ndvi_drop_threshold * 1.75) else "MODERATE"
        raw_patches.append(
            {
                "geometry_geojson": patch_geom,
                "centroid_lat": centroid_lat,
                "centroid_lon": centroid_lon,
                "pixel_count": pixel_count,
                "area_sqm": round(pixel_count * pixel_area_sqm, 2),
                "mean_ndvi_previous": round(comp_mean_prev, 4),
                "mean_ndvi_latest": round(comp_mean_latest, 4),
                "mean_ndvi_drop": round(mean_drop, 4),
                "max_ndvi_drop": round(max_drop, 4),
                "severity": severity,
                "prompt_message": PATCH_INSPECTION_MESSAGE,
                "_score": mean_drop * pixel_count,
            }
        )

    # Prioritize largest / sharpest greenness drops
    raw_patches.sort(key=lambda p: p["_score"], reverse=True)
    selected_patches = raw_patches[: cfg.max_patches]
    for idx, patch in enumerate(selected_patches, start=1):
        patch.pop("_score", None)
        patch["patch_index"] = idx
        patch["label"] = f"Spot #{idx}"

    status_msg = (
        f"Found {len(selected_patches)} spot(s) that look less green than in the previous image."
        if selected_patches
        else "No patches showed a significant drop in greenness between these two captures."
    )

    return {
        "status": "COMPLETED",
        "status_message": status_msg,
        "usable_pixel_count": usable_pixel_count,
        "total_field_pixel_count": total_field_pixels,
        "usable_coverage_pct": usable_coverage_pct,
        "previous_usable_coverage_pct": prev_usable_pct,
        "latest_usable_coverage_pct": latest_usable_pct,
        "mean_ndvi_previous": round(mean_prev, 4),
        "mean_ndvi_latest": round(mean_latest, 4),
        "mean_ndvi_delta": round(mean_delta, 4),
        "patches": selected_patches,
    }
