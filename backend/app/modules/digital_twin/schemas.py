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
    crop_type: Optional[str] = Field(default=None, max_length=100, description="Cultivated crop variety")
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
    pump_discharge_lph: Optional[float] = Field(default=None, ge=0.0, description="Pump flow rate in litres per hour (LPH)")
    last_irrigated_at: Optional[datetime] = Field(default=None, description="Timestamp of most recent irrigation event")
    rotation_deg: Optional[float] = Field(default=0.0, description="Field orientation angle in degrees (0-360)")
    row_spacing_m: Optional[float] = Field(default=0.8, ge=0.1, le=5.0, description="Crop row spacing in meters")
    row_direction_deg: Optional[float] = Field(default=0.0, description="Crop furrow / row direction in degrees")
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
    pump_discharge_lph: Optional[float] = Field(default=None, ge=0.0)
    last_irrigated_at: Optional[datetime] = Field(default=None)
    rotation_deg: Optional[float] = Field(default=None)
    row_spacing_m: Optional[float] = Field(default=None)
    row_direction_deg: Optional[float] = Field(default=None)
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
    pump_discharge_lph: Optional[float] = Field(default=None, ge=0.0)
    last_irrigated_at: Optional[datetime] = Field(default=None)
    rotation_deg: Optional[float] = Field(default=None)
    row_spacing_m: Optional[float] = Field(default=None)
    row_direction_deg: Optional[float] = Field(default=None)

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
    pump_discharge_lph: Optional[float] = None
    last_irrigated_at: Optional[datetime] = None
    rotation_deg: Optional[float] = 0.0
    row_spacing_m: Optional[float] = 0.8
    row_direction_deg: Optional[float] = 0.0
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
    layout_config: Optional[Dict[str, Any]] = Field(default=None, description="Persisted 3D layout including placed infrastructure and spatial metadata")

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
    layout_config: Optional[Dict[str, Any]] = Field(default=None)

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
    layout_config: Optional[Dict[str, Any]] = None
    plots_count: int = 0
    is_gps_verified: bool = True
    is_location_consistent: bool = True
    location_inconsistency_note: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

class FarmDetailResponse(FarmResponse):
    plots: List[PlotResponse] = []

    model_config = ConfigDict(from_attributes=True)

class ReverseGeocodeResponse(BaseModel):
    latitude: float
    longitude: float
    state: Optional[str] = None
    district: Optional[str] = None
    village: Optional[str] = None
    address: Optional[str] = None
    full_name: Optional[str] = None
    postcode: Optional[str] = None
    country: Optional[str] = "India"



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
    crop_variety: Optional[str] = None
    scientific_name: str
    planting_date: str
    has_real_planting_date: bool
    is_available: bool = True
    is_illustrative_3d: bool = False
    unavailability_reason: Optional[str] = None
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


# -------------------------------------------------------------
# Smart Irrigation & Water Management Schemas (FAO-56)
# -------------------------------------------------------------
class IrrigationRecordCreate(BaseModel):
    water_applied_litres: Optional[float] = Field(default=None, ge=0.0, description="Volume of water applied in litres")
    water_applied_mm: Optional[float] = Field(default=None, ge=0.0, description="Irrigation water depth applied in mm")
    duration_minutes: Optional[int] = Field(default=None, ge=0, description="Irrigation run duration in minutes")
    irrigation_method: Optional[str] = Field(default=None, max_length=100, description="Drip, Sprinkler, Furrow, Basin, Flood")
    source: Optional[str] = Field(default="MANUAL", max_length=50, description="MANUAL, AUTOMATED_PUMP, SMART_SCHEDULE")
    applied_at: Optional[datetime] = Field(default=None, description="Timestamp when irrigation was executed")
    notes: Optional[str] = Field(default=None, max_length=1000, description="Farmer field observations")
    soil_moisture_before: Optional[float] = Field(default=None, ge=0.0, le=100.0)
    soil_moisture_after: Optional[float] = Field(default=None, ge=0.0, le=100.0)

class IrrigationRecordResponse(BaseModel):
    id: uuid.UUID
    field_id: uuid.UUID
    farm_id: uuid.UUID
    water_applied_litres: Optional[float] = None
    water_applied_mm: Optional[float] = None
    duration_minutes: Optional[int] = None
    irrigation_method: Optional[str] = None
    source: str = "MANUAL"
    applied_at: datetime
    notes: Optional[str] = None
    soil_moisture_before: Optional[float] = None
    soil_moisture_after: Optional[float] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

class FieldIrrigationRecommendation(BaseModel):
    plot_id: str
    plot_name: str
    crop_type: str
    crop_variety: Optional[str] = None
    growth_stage: str
    visual_3d_stage: str
    soil_type: str
    area_acres: float
    irrigation_type: str
    
    # Recommendation status
    status: str = Field(..., description="IRRIGATION_REQUIRED, IRRIGATION_RECOMMENDED_SOON, SUFFICIENT_MOISTURE, INITIAL_ESTIMATE_LOW_CONFIDENCE, RAINFALL_EXPECTED, INSUFFICIENT_DATA")
    urgency: str = Field(..., description="CRITICAL, MODERATE, LOW, NONE")
    confidence_level: str = Field(default="MEDIUM", description="HIGH, MEDIUM, LOW_ASSUMED_BASELINE, INSUFFICIENT_DATA")
    data_provenance: str = Field(default="CALCULATED_WATER_BALANCE", description="MEASURED_SOIL_TELEMETRY, CALCULATED_WATER_BALANCE, ASSUMED_BASELINE_INITIALIZATION, MISSING_CROP_TYPE")
    is_available: bool = True
    
    # FAO-56 scientific metrics
    et0_mm_day: float = Field(..., description="Reference evapotranspiration (Open-Meteo / FAO-56 Penman-Monteith / Hargreaves)")
    kc: float = Field(..., description="Crop coefficient for current phenological stage")
    etc_mm_day: float = Field(..., description="Crop evapotranspiration Kc * ET0")
    effective_rainfall_mm: float = Field(..., description="Effective rainfall received recently (USDA-SCS method)")
    forecast_rain_next_48h_mm: float = Field(..., description="Predicted precipitation over next 48 hours")
    
    # Soil reservoir water balance
    current_depletion_mm: float = Field(..., description="Current root zone moisture depletion Dr")
    raw_mm: float = Field(..., description="Readily available water p * TAW")
    taw_mm: float = Field(..., description="Total available water AWC * Zr")
    rooting_depth_m: float = Field(..., description="Current effective crop rooting depth")
    application_efficiency_pct: float = Field(..., description="Irrigation system efficiency (e.g. Drip 90%, Sprinkler 75%, Furrow 55%)")
    
    # Actionable recommendations
    net_irrigation_req_mm: float = Field(..., description="Net water required to restore root zone to field capacity")
    gross_irrigation_req_mm: float = Field(..., description="Gross water depth accounting for application losses")
    gross_irrigation_req_litres: float = Field(..., description="Total gross volume required in Litres")
    recommended_timing: str = Field(..., description="Optimal execution window (Early morning / late evening)")
    
    # Pump runtime
    pump_discharge_lph: Optional[float] = Field(default=None, description="Configured pump flow rate in LPH")
    pump_duration_hours: Optional[float] = Field(default=None, description="Calculated pump run hours")
    pump_duration_minutes: Optional[int] = Field(default=None, description="Calculated pump run minutes")
    
    next_assessment_hours: int = Field(default=24, description="Recommended interval until next re-evaluation")
    deficit_or_surplus_litres: float = Field(..., description="Negative = moisture deficit, Positive = moisture surplus")
    soil_moisture_pct: Optional[float] = None
    last_irrigated_at: Optional[datetime] = None
    calculation_notes: List[str] = []

class FarmIrrigationPlanResponse(BaseModel):
    farm_id: str
    farm_name: str
    generated_at: str
    total_farm_water_req_litres: float
    total_irrigable_acres: float
    summary: Dict[str, Any]
    fields: List[FieldIrrigationRecommendation]
    weather_summary: Dict[str, Any]

class ActiveEquipmentItem(BaseModel):
    booking_id: str
    equipment_id: str
    name: str
    category: str
    brand: Optional[str] = None
    model_name: Optional[str] = None
    image_url: Optional[str] = None
    start_date: str
    end_date: str
    status: str
    payment_status: str

class FarmActiveEquipmentResponse(BaseModel):
    farm_id: str
    active_equipment: List[ActiveEquipmentItem]


# -------------------------------------------------------------
# Farm 3D Layout Customization & Spatial Engine Schemas
# -------------------------------------------------------------
class PlacedAssetItem(BaseModel):
    id: str = Field(..., description="Unique ID of the placed asset instance")
    type: str = Field(..., description="Asset type identifier (e.g. farmhouse, equipment_shed, water_tank, tree, fence)")
    name: Optional[str] = None
    position: List[float] = Field(..., min_length=2, max_length=3, description="Local coordinate [x, y, z] or [x, z]")
    rotation: Optional[Any] = Field(default=0.0, description="Rotation in degrees or Euler [rx, ry, rz]")
    scale: Optional[Any] = Field(default=1.0, description="Uniform scalar or [sx, sy, sz]")
    metadata: Optional[Dict[str, Any]] = Field(default_factory=dict, description="Custom metadata or properties")

class PlotLayoutItem(BaseModel):
    id: Optional[str] = None
    name: str
    area_acres: Optional[float] = 1.0
    crop_type: Optional[str] = "Maize"
    crop_variety: Optional[str] = None
    planting_date: Optional[datetime] = None
    irrigation_type: Optional[str] = "Drip Irrigation"
    polygon_coords: Any = Field(..., description="2D polygon vertices or center+dimensions")
    rotation_deg: Optional[float] = 0.0
    row_spacing_m: Optional[float] = 0.8
    row_direction_deg: Optional[float] = 0.0

class SpatialErrorSchema(BaseModel):
    code: str
    message: str
    entity_type: str
    entity_id: Optional[str] = None
    conflicting_entity_id: Optional[str] = None
    details: Dict[str, Any] = Field(default_factory=dict)

class SpatialValidationResponse(BaseModel):
    is_valid: bool
    errors: List[SpatialErrorSchema] = []
    warnings: List[str] = []

class FarmLayoutUpdateRequest(BaseModel):
    placed_assets: List[PlacedAssetItem] = []
    plots: Optional[List[PlotLayoutItem]] = None
    boundary_geojson: Optional[Dict[str, Any]] = None
    roads: Optional[List[Any]] = None
    pipelines: Optional[List[Any]] = None
    fences: Optional[List[Any]] = None

class FarmLayoutResponse(BaseModel):
    farm_id: uuid.UUID
    farm_name: str
    boundary_geojson: Optional[Dict[str, Any]] = None
    placed_assets: List[Dict[str, Any]] = []
    plots: List[PlotResponse] = []
    validation: SpatialValidationResponse
