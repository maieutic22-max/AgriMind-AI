"""
Pydantic Schemas for Crop Intelligence - Smart Crop Recommendation
Module: Crop Intelligence (Member 2)
Specification: Aligns with SHARED_API_CONTRACTS.md and AgriMind standard envelopes.
Supports both Farmer Mode (Auto-Resolution via GPS/District & Soil Type)
and Expert/Agronomist Mode (Explicit Manual Sliders / Lab Measurements).
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


class CropRecommendationRequest(BaseModel):
    """
    Farmer soil and environmental parameters required for ML crop recommendation.
    Supports:
    1. Farmer Mode: Provide location (district or latitude/longitude) + soil_type.
       Backend automatically resolves weather and soil health card medians.
    2. Expert Mode: Explicit numeric values for any or all parameters.
    """
    # Optional Soil Parameters (if None, resolved via Soil Knowledge Base / District SHC)
    nitrogen: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=300.0,
        description="Soil Nitrogen (N) content in kg/ha (0 - 300). Auto-resolved if omitted."
    )
    phosphorus: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=300.0,
        description="Soil Phosphorus (P) content in kg/ha (0 - 300). Auto-resolved if omitted."
    )
    potassium: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=300.0,
        description="Soil Potassium (K) content in kg/ha (0 - 300). Auto-resolved if omitted."
    )
    ph: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=14.0,
        description="Soil pH on standard chemical scale (0.0 - 14.0). Auto-resolved if omitted."
    )

    # Optional Micro-Climatic Parameters (if None, resolved via Open-Meteo Weather API)
    temperature: Optional[float] = Field(
        default=None,
        ge=-10.0,
        le=60.0,
        description="Ambient temperature in °Celsius (-10 to 60). Auto-resolved if omitted."
    )
    humidity: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=100.0,
        description="Relative atmospheric humidity percentage (0 - 100%). Auto-resolved if omitted."
    )
    rainfall: Optional[float] = Field(
        default=None,
        ge=0.0,
        le=2000.0,
        description="Seasonal precipitation in millimeters (0 - 2000 mm). Auto-resolved if omitted."
    )

    # Farmer Usability & Location Fields
    district: Optional[str] = Field(
        default=None,
        description="District name for regional soil & weather resolution (e.g., 'Pune', 'Nashik', 'Ludhiana')"
    )
    state: Optional[str] = Field(
        default=None,
        description="State name (e.g., 'Maharashtra', 'Punjab')"
    )
    latitude: Optional[float] = Field(
        default=None,
        ge=-90.0,
        le=90.0,
        description="GPS latitude coordinate for precision weather lookup"
    )
    longitude: Optional[float] = Field(
        default=None,
        ge=-180.0,
        le=180.0,
        description="GPS longitude coordinate for precision weather lookup"
    )
    soil_type: Optional[str] = Field(
        default=None,
        description="Visual soil type for qualitative nutrient mapping (e.g., 'black', 'red', 'alluvial', 'sandy', 'clay_loam')"
    )

    # Metadata & Farm Hierarchy
    farm_id: Optional[str] = Field(
        default=None,
        description="Optional associated Farm UUID identifier"
    )
    field_id: Optional[str] = Field(
        default=None,
        description="Optional associated FarmField / Plot UUID identifier"
    )

    model_config = ConfigDict(
        json_schema_extra={
            "example": {
                "district": "Pune",
                "soil_type": "black",
                "farm_id": "1a42b8e2-5678-4321-a1b2-c3d4e5f67890"
            }
        }
    )


class CropSuitabilityItem(BaseModel):
    """Individual ranked crop recommendation with suitability score and agronomic explanation."""
    rank: int = Field(..., ge=1, description="Recommendation rank order (1 is highest)")
    crop_id: str = Field(..., description="Canonical lowercase crop identifier (e.g., 'rice')")
    crop_name: str = Field(..., description="Human-readable crop name (e.g., 'Rice')")
    
    # Model Score Terminology (Preferred)
    model_score: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Random Forest ensemble voting proportion (0.0000 - 1.0000). Represents relative alignment with training patterns, not a real-world probability or yield guarantee."
    )
    model_score_percentage: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Model voting proportion expressed as a percentage (0.0% - 100.0%)"
    )

    # Backwards-compatible aliases
    confidence_score: float = Field(
        ...,
        ge=0.0,
        le=1.0,
        description="Alias for model_score retained for API client backwards compatibility"
    )
    confidence_percentage: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Alias for model_score_percentage retained for API client backwards compatibility"
    )

    suitability: str = Field(
        ...,
        description="Agronomic suitability classification: 'High Suitability' (score >= 0.50), 'Moderate Suitability' (0.20 <= score < 0.50), 'Low Suitability' (0.01 <= score < 0.20), or 'Not Recommended' (score < 0.01)"
    )
    is_tied: bool = Field(
        default=False,
        description="True if this candidate shares an identical model score with one or more other ranked crops"
    )
    agronomic_reason: str = Field(
        ...,
        description="Grounded explanation comparing input soil and climate parameters to crop requirements"
    )
    model_score_note: str = Field(
        default="Ensemble tree voting proportion reflecting relative pattern match, not a calibrated probability or harvest yield guarantee.",
        description="Technical transparency disclaimer regarding model outputs"
    )


class CropRecommendationData(BaseModel):
    """Payload data block inside the standard API response envelope."""
    recommendation_id: str = Field(..., description="Unique UUID for this recommendation query")
    evaluated_at: str = Field(..., description="ISO-8601 UTC timestamp of evaluation")
    model_name: str = Field(..., description="Name of the underlying ML architecture")
    model_version: str = Field(default="1.0.0", description="Model version tag")
    
    # Resolution Transparency
    resolution_mode: str = Field(
        default="manual_override",
        description="Indicates whether parameters were 'auto_resolved' (Farmer Mode) or 'manual_override' (Expert Mode)"
    )
    resolved_sources: Dict[str, str] = Field(
        default_factory=dict,
        description="Sources used to determine soil nutrients and micro-climatic values"
    )
    
    input_parameters: Dict[str, float] = Field(..., description="Echo of all 7 evaluated parameters")
    top_crop: CropSuitabilityItem = Field(..., description="The single highest-ranked crop recommendation")
    top_3_recommendations: List[CropSuitabilityItem] = Field(
        ...,
        min_length=1,
        max_length=3,
        description="Top 3 ranked alternative crop candidates"
    )
    top_5_recommendations: List[CropSuitabilityItem] = Field(
        ...,
        min_length=1,
        max_length=5,
        description="Top 5 ranked alternative crop candidates"
    )


class CropRecommendationResponse(BaseModel):
    """Standard AgriMind AI success envelope for crop recommendation."""
    status: str = Field(default="success", description="Status code ('success' or 'error')")
    data: CropRecommendationData
    meta: Dict[str, Any] = Field(
        ...,
        description="Metadata envelope containing timestamp, API version, and execution info"
    )


# Supporting Schemas for Location, Soil Types, and Weather Preview
class DistrictItem(BaseModel):
    id: str
    name: str
    state: str
    latitude: float
    longitude: float
    primary_soil: str


class SoilTypeItem(BaseModel):
    id: str
    name: str
    description: str
    texture: str


class LocationsAndSoilsResponse(BaseModel):
    districts: List[DistrictItem]
    soil_types: List[SoilTypeItem]


class WeatherPreviewRequest(BaseModel):
    district: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None


class WeatherPreviewResponse(BaseModel):
    status: str = "success"
    temperature: float
    humidity: float
    rainfall: float
    source: str
    district: str
    state: str
    is_live_api: bool
