import uuid
from datetime import datetime
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, ConfigDict


class BoundarySaveRequest(BaseModel):
    """Confirmed WGS84 GeoJSON Polygon representing a real-world farm field."""
    boundary_geojson: Dict[str, Any] = Field(
        ...,
        description="GeoJSON Polygon or Feature(Polygon) in WGS84 [longitude, latitude]",
    )
    boundary_label: Optional[str] = Field(
        default=None,
        max_length=255,
        description="Optional provenance label (e.g. 'Approximate boundary traced from satellite imagery')",
    )


class BoundaryMetadataResponse(BaseModel):
    field_id: uuid.UUID
    farm_id: uuid.UUID
    field_name: str
    has_confirmed_boundary: bool
    boundary_geojson: Optional[Dict[str, Any]] = None
    boundary_hash: Optional[str] = None
    boundary_label: Optional[str] = None
    area_sqm: Optional[float] = None
    area_acres: Optional[float] = None
    centroid: Optional[Dict[str, float]] = None
    bbox: Optional[List[float]] = None


class SatelliteScanRunRequest(BaseModel):
    """Optional threshold overrides when running an on-demand Sentinel-2 scan."""
    force_refresh: bool = Field(
        default=False,
        description="Bypass scan-pair cache check and re-evaluate against Copernicus Catalog.",
    )
    lookback_days: Optional[int] = Field(default=None, ge=7, le=365)
    max_scene_cloud_pct: Optional[float] = Field(default=None, ge=1.0, le=100.0)
    ndvi_drop_threshold: Optional[float] = Field(default=None, ge=0.02, le=0.9)
    min_patch_pixels: Optional[int] = Field(default=None, ge=1, le=100)


class ObservationResponse(BaseModel):
    id: uuid.UUID
    patch_id: Optional[uuid.UUID] = None
    scan_id: uuid.UUID
    field_id: uuid.UUID
    note: str
    photo_url: Optional[str] = None
    has_photo: bool = False
    observed_at: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SatellitePatchResponse(BaseModel):
    id: uuid.UUID
    scan_id: uuid.UUID
    field_id: uuid.UUID
    patch_index: int
    label: str
    geometry_geojson: Dict[str, Any]
    centroid_lat: float
    centroid_lon: float
    pixel_count: int
    area_sqm: float
    mean_ndvi_previous: float
    mean_ndvi_latest: float
    mean_ndvi_drop: float
    max_ndvi_drop: float
    severity: str
    prompt_message: str
    observations: List[ObservationResponse] = []

    model_config = ConfigDict(from_attributes=True)


class SatelliteScanResponse(BaseModel):
    id: uuid.UUID
    field_id: uuid.UUID
    farm_id: uuid.UUID
    boundary_hash: str
    boundary_geojson: Dict[str, Any]
    status: str
    status_message: Optional[str] = None
    latest_capture_id: Optional[str] = None
    latest_capture_date: Optional[datetime] = None
    latest_cloud_cover_pct: Optional[float] = None
    previous_capture_id: Optional[str] = None
    previous_capture_date: Optional[datetime] = None
    previous_cloud_cover_pct: Optional[float] = None
    usable_pixel_count: int = 0
    total_field_pixel_count: int = 0
    usable_coverage_pct: float = 0.0
    mean_ndvi_latest: Optional[float] = None
    mean_ndvi_previous: Optional[float] = None
    mean_ndvi_delta: Optional[float] = None
    thresholds_used: Optional[Dict[str, Any]] = None
    grid_metadata: Optional[Dict[str, Any]] = None
    is_cached_result: bool = False
    provider_name: str = "Copernicus Data Space Sentinel Hub (Sentinel-2 L2A)"
    patches: List[SatellitePatchResponse] = []
    observations: List[ObservationResponse] = []
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class FieldSatelliteOverviewResponse(BaseModel):
    field_id: uuid.UUID
    farm_id: uuid.UUID
    field_name: str
    farm_name: str
    farm_latitude: Optional[float] = None
    farm_longitude: Optional[float] = None
    has_confirmed_boundary: bool
    boundary: Optional[BoundaryMetadataResponse] = None
    requires_fresh_scan: bool = False
    last_successful_scan: Optional[SatelliteScanResponse] = None
    latest_attempt: Optional[SatelliteScanResponse] = None
    default_thresholds: Dict[str, Any]
    copernicus_configured: bool = False


class RunScanOutcomeResponse(BaseModel):
    outcome: str  # COMPLETED | NO_PATCHES_FLAGGED | CACHED_HIT | INADEQUATE_CLEAR_IMAGERY | INSUFFICIENT_USABLE_PIXELS | PROVIDER_ERROR
    message: str
    scan: Optional[SatelliteScanResponse] = None
    last_successful_scan: Optional[SatelliteScanResponse] = None
