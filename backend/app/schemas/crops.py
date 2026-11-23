"""
Pydantic Schemas for Crop Intelligence - Smart Crop Recommendation
Module: Crop Intelligence (Member 2)
Specification: Aligns with SHARED_API_CONTRACTS.md and AgriMind standard envelopes.
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


class CropRecommendationRequest(BaseModel):
    """
    Farmer soil and environmental parameters required for ML crop recommendation.
    Enforces strict numeric range validation grounded in agricultural bounds.
    """
    nitrogen: float = Field(
        ...,
        ge=0.0,
        le=300.0,
        description="Soil Nitrogen (N) content in kg/ha equivalent (valid range: 0 - 300)"
    )
    phosphorus: float = Field(
        ...,
        ge=0.0,
        le=300.0,
        description="Soil Phosphorus (P) content in kg/ha equivalent (valid range: 0 - 300)"
    )
    potassium: float = Field(
        ...,
        ge=0.0,
        le=300.0,
        description="Soil Potassium (K) content in kg/ha equivalent (valid range: 0 - 300)"
    )
    temperature: float = Field(
        ...,
        ge=-10.0,
        le=60.0,
        description="Ambient temperature in °Celsius (valid range: -10 to 60)"
    )
    humidity: float = Field(
        ...,
        ge=0.0,
        le=100.0,
        description="Relative atmospheric humidity percentage (valid range: 0 - 100%)"
    )
    ph: float = Field(
        ...,
        ge=0.0,
        le=14.0,
        description="Soil pH value on standard chemical scale (valid range: 0.0 - 14.0)"
    )
    rainfall: float = Field(
        ...,
        ge=0.0,
        le=2000.0,
        description="Annual / seasonal precipitation in millimeters (valid range: 0 - 2000 mm)"
    )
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
                "nitrogen": 90.0,
                "phosphorus": 42.0,
                "potassium": 43.0,
                "temperature": 20.8,
                "humidity": 82.0,
                "ph": 6.5,
                "rainfall": 202.9,
                "farm_id": "1a42b8e2-5678-4321-a1b2-c3d4e5f67890",
                "field_id": "d932e6a1-9012-4567-b890-123456789abc"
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
    input_parameters: Dict[str, float] = Field(..., description="Echo of input parameters evaluated")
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
