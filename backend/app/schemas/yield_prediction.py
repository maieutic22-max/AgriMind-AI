"""
Pydantic Schemas for Crop Yield Prediction
Module: Crop Yield Prediction (Member 2)
Specification: Aligns with Stage 12 requirements and AgriMind standard envelopes.
Enforces zero target leakage (Production strictly banned as an input).
"""

from typing import List, Dict, Any, Optional
from pydantic import BaseModel, Field, ConfigDict, model_validator


class CropYieldPredictRequest(BaseModel):
    """
    Input parameters for Crop Yield Prediction.
    Represents agro-climatic conditions and input application rates.
    Production is strictly prohibited to prevent target leakage.
    """
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "crop": "Rice",
                "state": "West Bengal",
                "season": "Kharif",
                "crop_year": 2024,
                "annual_rainfall": 1750.0,
                "fertilizer_rate_kg_ha": 145.0,
                "pesticide_rate_kg_ha": 0.28
            }
        }
    )

    crop: str = Field(
        ...,
        min_length=2,
        max_length=60,
        description="Agricultural crop name (e.g., 'Rice', 'Wheat', 'Maize', 'Sugarcane', 'Cotton')"
    )
    state: str = Field(
        ...,
        min_length=2,
        max_length=60,
        description="Indian State or Union Territory (e.g., 'West Bengal', 'Punjab', 'Maharashtra')"
    )
    season: str = Field(
        ...,
        min_length=3,
        max_length=30,
        description="Cropping season ('Kharif', 'Rabi', 'Summer', 'Autumn', 'Winter', or 'Whole Year')"
    )
    crop_year: int = Field(
        ...,
        ge=1990,
        le=2035,
        description="Calendar crop year (1990 - 2035)"
    )
    annual_rainfall: float = Field(
        ...,
        gt=0.0,
        le=10000.0,
        description="Annual / cumulative precipitation in millimeters (0 < rainfall <= 10000 mm)"
    )
    fertilizer_rate_kg_ha: float = Field(
        ...,
        ge=0.0,
        le=1000.0,
        description="Chemical / organic fertilizer application intensity in kg/ha (0 <= rate <= 1000 kg/ha)"
    )
    pesticide_rate_kg_ha: float = Field(
        ...,
        ge=0.0,
        le=20.0,
        description="Pesticide chemical application intensity in kg/ha (0 <= rate <= 20 kg/ha)"
    )


class YieldInputsSummary(BaseModel):
    """Summary of validated input features and physical units."""
    crop: str
    state: str
    season: str
    crop_year: int
    annual_rainfall_mm: float
    fertilizer_rate_kg_ha: float
    pesticide_rate_kg_ha: float


class CropYieldData(BaseModel):
    """Payload of Crop Yield Prediction result."""
    crop: str
    state: str
    season: str
    crop_year: int
    predicted_yield: float = Field(..., description="Estimated harvested yield in metric tonnes per hectare (t/ha)")
    unit: str = Field(default="tonnes per hectare", description="Physical unit of prediction (t/ha)")
    model_name: str = Field(default="XGBoost Regressor", description="Name of the underlying trained ML model")
    model_version: str = Field(default="1.0.0", description="Model bundle version")
    domain_status: str = Field(..., description="'in_domain' or 'out_of_domain'")
    warnings: List[str] = Field(default_factory=list, description="Agronomic or data-domain boundary warnings")
    interpretation: str = Field(..., description="Clear non-fabricated interpretation of the estimated yield")
    timing_limitation: str = Field(..., description="Explanation of temporal context and pre-sowing vs in-season usage")
    inputs_summary: YieldInputsSummary


class CropYieldResponse(BaseModel):
    """Standard AgriMind response envelope for yield prediction."""
    status: str = Field(default="success")
    data: CropYieldData
    meta: Dict[str, Any]


class SupportedFeaturesResponse(BaseModel):
    """Metadata regarding supported crops, states, seasons, and baseline numerical ranges."""
    total_crops: int
    crops: List[str]
    total_states: int
    states: List[str]
    seasons: List[str]
    numerical_ranges: Dict[str, Dict[str, float]]
