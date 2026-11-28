"""
Pydantic Schemas for Fertilizer Nutrient Recommendation Engine.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 17)
Specification: Strictly follows verified STCR peer-reviewed calibrations from Stage 16.3.
"""

from enum import Enum
from typing import List, Tuple, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict, model_validator

class PhosphorusMethod(str, Enum):
    """Laboratory analytical extractant methods for available soil phosphorus."""
    BRAY_P1 = "bray_p1"  # Bray & Kurtz No. 1 (0.03N NH4F + 0.025N HCl) - acidic/neutral Alfisols
    OLSEN_P = "olsen_p"  # Olsen (0.5M NaHCO3, pH 8.5) - neutral/alkaline/calcareous soils


class NitrogenMethod(str, Enum):
    """Laboratory analytical extractant methods for available soil nitrogen."""
    KMNO4_N = "kmno4_n"  # Alkaline Permanganate Distillation (Subbiah & Asija, 1956)


class PotassiumMethod(str, Enum):
    """Laboratory analytical extractant methods for available soil potassium."""
    NH4OAC_K = "nh4oac_k"  # Neutral Normal Ammonium Acetate (1N NH4OAc, pH 7.0) Flame Photometry


class NutrientDispositionStatus(str, Enum):
    """
    Agronomic disposition status for individual calculated nutrient requirement.
    Remediated in Stage 17.3: Eliminates unvalidated claims of nutrient omission sufficiency.
    """
    APPLICATION_REQUIRED = "APPLICATION_REQUIRED"  # Calculated fertilizer dose is positive
    CALCULATED_ZERO_DOSE = "CALCULATED_ZERO_DOSE"  # Calculated dose is zero or negative within validated calibration range
    UNCALIBRATED_EXTRAPOLATION = "UNCALIBRATED_EXTRAPOLATION"  # Soil test value exceeds calibration maximum


class NutrientDoseStatus(str, Enum):
    """
    Deprecated: Retained for backward compatibility with Stage 17.1 callers.
    Use NutrientDispositionStatus for all new code.
    """
    APPLICATION_REQUIRED = "APPLICATION_REQUIRED"
    CALCULATED_ZERO_DOSE = "CALCULATED_ZERO_DOSE"
    UNCALIBRATED_EXTRAPOLATION = "UNCALIBRATED_EXTRAPOLATION"
    OMISSION_VALIDATED_SUFFICIENT = "CALCULATED_ZERO_DOSE"
    OUT_OF_CALIBRATION_EXCESS = "UNCALIBRATED_EXTRAPOLATION"


class FertilizerNutrientRequest(BaseModel):
    """
    Input schema for soil-test-based fertilizer nutrient demand calculation.
    Target yield in t/ha is converted to q/ha (T * 10) by the engine.
    """
    model_config = ConfigDict(
        extra="forbid",
        json_schema_extra={
            "example": {
                "crop": "Hybrid Maize",
                "state": "Karnataka",
                "zone": "Zone 6 (Southern Dry Zone)",
                "soil_type": "Red Sandy Loam",
                "target_yield_t_ha": 6.0,
                "soil_nitrogen_kgha": 220.0,
                "soil_phosphorus_kgha": 25.0,
                "soil_potassium_kgha": 180.0,
                "nitrogen_method": "kmno4_n",
                "phosphorus_method": "bray_p1",
                "potassium_method": "nh4oac_k",
                "fym_applied_t_ha": 0.0
            }
        }
    )

    crop: str = Field(
        ...,
        min_length=2,
        max_length=60,
        description="Agricultural crop name (must match verified STCR registry, e.g. 'Hybrid Maize', 'Finger Millet', 'Aerobic Rice')"
    )
    state: str = Field(
        default="Karnataka",
        min_length=2,
        max_length=60,
        description="Indian state (Grade A equations calibrated for 'Karnataka')"
    )
    zone: Optional[str] = Field(
        default=None,
        description="Agro-climatic zone (e.g. 'Zone 6 (Southern Dry Zone)', 'Zone 5 (Eastern Dry Zone)')"
    )
    soil_type: Optional[str] = Field(
        default="Red Sandy Loam",
        description="Soil texture or soil order (e.g. 'Red Sandy Loam', 'Alfisol')"
    )
    target_yield_t_ha: float = Field(
        ...,
        gt=0.0,
        le=20.0,
        description="Targeted harvested yield in metric tonnes per hectare (t/ha). Engine converts to q/ha."
    )
    soil_nitrogen_kgha: float = Field(
        ...,
        ge=0.0,
        le=1000.0,
        description="Soil available Nitrogen in kg/ha (Alkaline KMnO4-N distillation)"
    )
    soil_phosphorus_kgha: float = Field(
        ...,
        ge=0.0,
        le=300.0,
        description="Soil available Phosphorus in kg P2O5/ha"
    )
    soil_potassium_kgha: float = Field(
        ...,
        ge=0.0,
        le=1200.0,
        description="Soil available Potassium in kg K2O/ha (1N NH4OAc-K flame photometry)"
    )
    nitrogen_method: NitrogenMethod = Field(
        default=NitrogenMethod.KMNO4_N,
        description="Soil testing laboratory analytical method for available nitrogen"
    )
    phosphorus_method: PhosphorusMethod = Field(
        ...,
        description="Soil testing laboratory analytical method for available phosphorus ('bray_p1' or 'olsen_p')"
    )
    potassium_method: PotassiumMethod = Field(
        default=PotassiumMethod.NH4OAC_K,
        description="Soil testing laboratory analytical method for available potassium"
    )
    fym_applied_t_ha: float = Field(
        default=0.0,
        ge=0.0,
        le=50.0,
        description="Farmyard manure (FYM) applied in metric tonnes per hectare (t/ha)"
    )


class NutrientRequirementItem(BaseModel):
    """Detailed calculation and agronomic status for a single elemental macronutrient."""
    nutrient: str = Field(..., description="Nutrient name ('Nitrogen (N)', 'Phosphorus (P2O5)', 'Potassium (K2O)')")
    recommended_dose_kgha: float = Field(..., ge=0.0, description="Recommended fertilizer nutrient dose in kg/ha (clamped at 0.0)")
    raw_calculated_dose_kgha: float = Field(..., description="Raw unclamped mathematical output from the STCR linear equation in kg/ha")
    status: NutrientDispositionStatus = Field(..., description="Agronomic disposition status")
    status_message: str = Field(..., description="Explanatory agronomic message regarding sufficiency or application need")
    soil_test_value_kgha: float = Field(..., description="Input soil test value in kg/ha")
    soil_test_method: str = Field(..., description="Analytical laboratory extractant method used")
    calibration_envelope_kgha: Tuple[float, float] = Field(..., description="Verified experimental calibration range (min_kgha, max_kgha)")


class FertilizerNutrientResponse(BaseModel):
    """Response payload for STCR nutrient calculation engine."""
    crop: str = Field(..., description="Normalized crop name")
    equation_id: str = Field(..., description="Unique registered STCR equation identifier (e.g. 'EQ-MAIZE-01')")
    state: str = Field(..., description="State calibration")
    zone: str = Field(..., description="Agro-climatic zone")
    soil_order: str = Field(..., description="Soil classification order")
    target_yield_t_ha: float = Field(..., description="Input target yield in metric tonnes per hectare (t/ha)")
    target_yield_q_ha: float = Field(..., description="Target yield converted to quintals per hectare (q/ha) used in equation")
    fym_applied_t_ha: float = Field(..., description="Farmyard manure applied in metric tonnes per hectare (t/ha)")
    fym_effective_om_input: float = Field(..., description="Effective organic manure term passed into equation")
    fym_effective_unit: str = Field(..., description="Unit of organic manure term in the underlying equation")
    nitrogen: NutrientRequirementItem = Field(..., description="Nitrogen requirement details")
    phosphorus: NutrientRequirementItem = Field(..., description="Phosphorus (P2O5) requirement details")
    potassium: NutrientRequirementItem = Field(..., description="Potassium (K2O) requirement details")
    warnings: List[str] = Field(default_factory=list, description="Agronomic and domain boundary warnings")
    citation: str = Field(..., description="Primary peer-reviewed research citation")


# Re-export Stage 19 & 20 Commercial Fertilizer Product, Scheduling and API Schemas
from app.schemas.fertilizer_products import (
    FertilizerStrategy,
    FertilizerProductGrade,
    ProductAllocationItem,
    NutrientBalance,
    ProductOptimizationResult,
    ScheduleSplitStage,
    CropApplicationSchedule,
    FertilizerRecommendationRequest,
    FertilizerRecommendationResponse,
    SupportedCropItem,
    SupportedFertilizerCropsResponse,
)
