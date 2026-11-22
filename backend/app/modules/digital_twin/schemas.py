import uuid
from datetime import datetime, timezone
from typing import List, Optional, Any, Dict, Generic, TypeVar
from pydantic import BaseModel, Field, field_validator, ConfigDict

T = TypeVar("T")

# -------------------------------------------------------------
# Common API Response Wrapper (Complies with Shared Contracts)
# -------------------------------------------------------------
class ApiResponse(BaseModel, Generic[T]):
    success: bool = True
    status: str = "success"
    data: T
    message: Optional[str] = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))

class MessageResponse(BaseModel):
    success: bool = True
    status: str = "success"
    message: str
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


# -------------------------------------------------------------
# Plot / FarmField Schemas
# -------------------------------------------------------------
class PlotBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Name or identifier of the plot")
    area_acres: float = Field(..., gt=0, description="Plot area in acres (must be greater than 0)")
    soil_type: Optional[str] = Field(default="Medium Black Clay Loam", max_length=100)
    crop_type: Optional[str] = Field(default="Maize", max_length=100, description="Cultivated crop variety")
    crop_variety: Optional[str] = Field(default=None, max_length=100, description="Specific hybrid or landrace cultivar")
    planting_date: Optional[datetime] = Field(default=None, description="Actual sowing or transplanting timestamp")
    expected_harvest_date: Optional[datetime] = Field(default=None, description="Calculated or targeted harvest date")
    soil_ph: Optional[float] = Field(default=None, ge=0.0, le=14.0, description="Soil pH value")
    nitrogen_ratio: Optional[float] = Field(default=None, ge=0.0, description="Soil available Nitrogen (N) kg/ha")
    phosphorus_ratio: Optional[float] = Field(default=None, ge=0.0, description="Soil available Phosphorus (P) kg/ha")
    potassium_ratio: Optional[float] = Field(default=None, ge=0.0, description="Soil available Potassium (K) kg/ha")
    irrigation_type: Optional[str] = Field(default="Drip Irrigation", max_length=100)
    irrigation_schedule: Optional[str] = Field(default=None, max_length=100)
    soil_moisture_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    polygon_coords: Optional[Any] = Field(default=None, description="GeoJSON coordinates or 2D vertex array")
    status: Optional[str] = Field(default="ACTIVE", max_length=50)

    @field_validator("name")
    @classmethod
    def validate_name_not_empty(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError("Plot name cannot be empty or pure whitespace")
        return trimmed

class PlotCreate(PlotBase):
    pass

class PlotUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    area_acres: Optional[float] = Field(default=None, gt=0)
    soil_type: Optional[str] = Field(default=None, max_length=100)
    crop_type: Optional[str] = Field(default=None, max_length=100)
    crop_variety: Optional[str] = Field(default=None, max_length=100)
    planting_date: Optional[datetime] = Field(default=None)
    expected_harvest_date: Optional[datetime] = Field(default=None)
    soil_ph: Optional[float] = Field(default=None, ge=0.0, le=14.0)
    nitrogen_ratio: Optional[float] = Field(default=None, ge=0.0)
    phosphorus_ratio: Optional[float] = Field(default=None, ge=0.0)
    potassium_ratio: Optional[float] = Field(default=None, ge=0.0)
    irrigation_type: Optional[str] = Field(default=None, max_length=100)
    irrigation_schedule: Optional[str] = Field(default=None, max_length=100)
    soil_moisture_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    polygon_coords: Optional[Any] = Field(default=None)
    status: Optional[str] = Field(default=None, max_length=50)

class PlotAgriculturalUpdate(BaseModel):
    crop_type: Optional[str] = Field(default=None, max_length=100)
    crop_variety: Optional[str] = Field(default=None, max_length=100)
    planting_date: Optional[datetime] = Field(default=None)
    expected_harvest_date: Optional[datetime] = Field(default=None)
    soil_ph: Optional[float] = Field(default=None, ge=0.0, le=14.0)
    nitrogen_ratio: Optional[float] = Field(default=None, ge=0.0)
    phosphorus_ratio: Optional[float] = Field(default=None, ge=0.0)
    potassium_ratio: Optional[float] = Field(default=None, ge=0.0)
    irrigation_type: Optional[str] = Field(default=None, max_length=100)
    irrigation_schedule: Optional[str] = Field(default=None, max_length=100)
    soil_moisture_pct: Optional[float] = Field(default=None, ge=0.0, le=100.0)

class PlotResponse(BaseModel):
    id: uuid.UUID
    farm_id: uuid.UUID
    name: str
    area_acres: float
    soil_type: Optional[str] = None
    crop_type: Optional[str] = "Maize"
    crop_variety: Optional[str] = None
    planting_date: Optional[datetime] = None
    expected_harvest_date: Optional[datetime] = None
    soil_ph: Optional[float] = None
    nitrogen_ratio: Optional[float] = None
    phosphorus_ratio: Optional[float] = None
    potassium_ratio: Optional[float] = None
    irrigation_type: Optional[str] = "Drip Irrigation"
    irrigation_schedule: Optional[str] = None
    soil_moisture_pct: Optional[float] = None
    polygon_coords: Optional[Any] = None
    status: str = "ACTIVE"
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


# -------------------------------------------------------------
# Farm Schemas
# -------------------------------------------------------------
class FarmBase(BaseModel):
    name: str = Field(..., min_length=1, max_length=255, description="Official name of the farm")
    location_name: Optional[str] = Field(default=None, max_length=255, description="Composite location: Village, District, State")
    state: Optional[str] = Field(default=None, max_length=100, description="State (e.g. Maharashtra, Punjab)")
    district: Optional[str] = Field(default=None, max_length=100, description="District (e.g. Nashik, Ludhiana)")
    village: Optional[str] = Field(default=None, max_length=100, description="Village or town name")
    address: Optional[str] = Field(default=None, max_length=500, description="Detailed physical address or landmark")
    description: Optional[str] = Field(default=None, max_length=1000, description="Farm description or notes")
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0, description="GPS Latitude in decimal degrees")
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0, description="GPS Longitude in decimal degrees")
    total_acres: Optional[float] = Field(default=None, gt=0, description="Total farm acreage (calculated or directly provided)")
    total_area: Optional[float] = Field(default=None, gt=0, description="Total land area in specified area_unit")
    area_unit: Optional[str] = Field(default="acres", description="Area measurement unit: 'acres' or 'hectares'")
    boundary_geojson: Optional[Dict[str, Any]] = Field(default=None, description="GeoJSON polygon, feature, or feature collection")

    @field_validator("name")
    @classmethod
    def validate_name_not_empty(cls, v: str) -> str:
        trimmed = v.strip()
        if not trimmed:
            raise ValueError("Farm name cannot be blank or whitespace only")
        return trimmed

    @field_validator("area_unit")
    @classmethod
    def validate_area_unit(cls, v: Optional[str]) -> str:
        if v is not None:
            unit = v.lower().strip()
            if unit not in ("acres", "hectares"):
                raise ValueError("area_unit must be either 'acres' or 'hectares'")
            return unit
        return "acres"

    @field_validator("boundary_geojson")
    @classmethod
    def validate_geojson_structure(cls, v: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
        if v is not None:
            if not isinstance(v, dict):
                raise ValueError("boundary_geojson must be a valid JSON object")
            if "type" in v and "coordinates" not in v and "features" not in v and "geometry" not in v:
                raise ValueError("GeoJSON geometry requires 'coordinates', 'geometry', or 'features'")
        return v

class FarmCreate(FarmBase):
    plots: Optional[List[PlotCreate]] = Field(default=None, description="Initial plots to create alongside farm")

class FarmUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=1, max_length=255)
    location_name: Optional[str] = Field(default=None, max_length=255)
    state: Optional[str] = Field(default=None, max_length=100)
    district: Optional[str] = Field(default=None, max_length=100)
    village: Optional[str] = Field(default=None, max_length=100)
    address: Optional[str] = Field(default=None, max_length=500)
    description: Optional[str] = Field(default=None, max_length=1000)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    total_acres: Optional[float] = Field(default=None, gt=0)
    total_area: Optional[float] = Field(default=None, gt=0)
    area_unit: Optional[str] = Field(default=None)
    boundary_geojson: Optional[Dict[str, Any]] = Field(default=None)

    @field_validator("name")
    @classmethod
    def validate_name_if_present(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            trimmed = v.strip()
            if not trimmed:
                raise ValueError("Farm name cannot be blank or whitespace only")
            return trimmed
        return v

    @field_validator("area_unit")
    @classmethod
    def validate_update_area_unit(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            unit = v.lower().strip()
            if unit not in ("acres", "hectares"):
                raise ValueError("area_unit must be either 'acres' or 'hectares'")
            return unit
        return v

class FarmResponse(BaseModel):
    id: uuid.UUID
    user_id: uuid.UUID
    name: str
    location_name: str
    state: Optional[str] = None
    district: Optional[str] = None
    village: Optional[str] = None
    address: Optional[str] = None
    description: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    total_acres: float
    total_area: Optional[float] = None
    area_unit: str = "acres"
    boundary_geojson: Optional[Dict[str, Any]] = None
    plots_count: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class FarmDetailResponse(FarmResponse):
    plots: List[PlotResponse] = []

    model_config = ConfigDict(from_attributes=True)


# -------------------------------------------------------------
# Weather & Crop Growth Prediction Schemas
# -------------------------------------------------------------
class FarmWeatherResponse(BaseModel):
    farm_id: uuid.UUID
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    data_source: str
    is_fallback: bool
    current: Dict[str, Any]
    forecast_days: List[Dict[str, Any]]
    last_updated: str

class CropGrowthPredictionResponse(BaseModel):
    plot_id: str
    plot_name: str
    crop_type: str
    crop_variety: str
    scientific_name: str
    planting_date: str
    has_real_planting_date: bool
    days_after_planting: int
    thermal_parameters: Dict[str, Any]
    growth_progress_pct: float
    current_growth_stage: str
    visual_3d_stage: str
    stage_description: str
    predicted_milestone_dates: Dict[str, str]
    harvest_window: Dict[str, Any]
    timeline_milestones: List[Dict[str, Any]]
    weather_summary: Dict[str, Any]
    data_sources: Optional[Dict[str, Any]] = None
    agronomic_insights: List[Dict[str, Any]]
    transparency: Dict[str, str]
