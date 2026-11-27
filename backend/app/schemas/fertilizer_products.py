"""
Pydantic Schemas for Commercial Fertilizer Products, Optimizer, and Application Scheduling.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 19)
Specification: Follows Government of India Fertilizer Control Order (FCO) 1985 Schedule I
and University of Agricultural Sciences (UAS), Bengaluru Package of Practices.
"""

from enum import Enum
from typing import List, Optional, Dict, Any, Tuple
from pydantic import BaseModel, Field, ConfigDict
from app.schemas.fertilizer import (
    PhosphorusMethod,
    NitrogenMethod,
    PotassiumMethod,
    FertilizerNutrientResponse,
)


class FertilizerStrategy(str, Enum):
    """Commercial fertilizer product combination strategy."""
    DAP_UREA_MOP = "DAP_UREA_MOP"      # Standard DAP + Urea + Muriate of Potash
    SSP_UREA_MOP = "SSP_UREA_MOP"      # Single Super Phosphate + Urea + MOP (Straight)
    NPK_COMPLEX = "NPK_COMPLEX"        # Complex NPK grade + top-up Urea/MOP


class FertilizerProductGrade(BaseModel):
    """Verified commercial fertilizer product grade with elemental macronutrient composition."""
    model_config = ConfigDict(frozen=True)

    product_id: str = Field(..., description="Unique product identifier (e.g. 'UREA', 'DAP', 'MOP', 'SSP')")
    name: str = Field(..., description="Commercial fertilizer product name")
    grade: str = Field(..., description="Guaranteed N:P2O5:K2O percentage grade (e.g. '46:0:0', '18:46:0')")
    n_pct: float = Field(..., ge=0.0, le=100.0, description="Guaranteed Nitrogen (N) content percentage by weight")
    p2o5_pct: float = Field(..., ge=0.0, le=100.0, description="Guaranteed Available Phosphate (P2O5) content percentage")
    k2o_pct: float = Field(..., ge=0.0, le=100.0, description="Guaranteed Potash (K2O) content percentage")
    fco_standard: str = Field(..., description="Fertilizer Control Order 1985 statutory specification reference")
    description: str = Field(..., description="Product physical nature and agronomic utility description")


class ProductAllocationItem(BaseModel):
    """Quantity and nutrient delivery of a single commercial fertilizer product."""
    product_id: str = Field(..., description="Product identifier")
    product_name: str = Field(..., description="Commercial product name")
    grade: str = Field(..., description="Guaranteed grade (N:P2O5:K2O)")
    quantity_kg_ha: float = Field(..., ge=0.0, description="Recommended product commercial quantity in kg/ha")
    n_supplied_kg_ha: float = Field(..., ge=0.0, description="Elemental Nitrogen supplied by this quantity (kg/ha)")
    p2o5_supplied_kg_ha: float = Field(..., ge=0.0, description="Available P2O5 supplied by this quantity (kg/ha)")
    k2o_supplied_kg_ha: float = Field(..., ge=0.0, description="Water-soluble K2O supplied by this quantity (kg/ha)")


class NutrientBalance(BaseModel):
    """Nutrient mass-balance comparison between STCR target demand and product delivery."""
    target_kg_ha: float = Field(..., ge=0.0, description="Calculated nutrient demand from STCR equation (kg/ha)")
    supplied_kg_ha: float = Field(..., ge=0.0, description="Total nutrient supplied by commercial products (kg/ha)")
    balance_kg_ha: float = Field(..., description="Net balance in kg/ha (supplied - target: positive is surplus, negative is deficit)")
    status: str = Field(..., description="Balance category: 'BALANCED', 'SURPLUS', or 'DEFICIT'")


class ProductOptimizationResult(BaseModel):
    """Complete product conversion result for calculated NPK demands."""
    strategy: FertilizerStrategy = Field(..., description="Optimization strategy used")
    products: List[ProductAllocationItem] = Field(..., description="Allocated commercial fertilizer products")
    total_product_quantity_kg_ha: float = Field(..., ge=0.0, description="Sum of all commercial fertilizer products in kg/ha")
    n_balance: NutrientBalance = Field(..., description="Nitrogen mass-balance")
    p2o5_balance: NutrientBalance = Field(..., description="Phosphorus (P2O5) mass-balance")
    k2o_balance: NutrientBalance = Field(..., description="Potassium (K2O) mass-balance")
    advisories: List[str] = Field(default_factory=list, description="Agronomic advisories, surplus warnings, and usage notes")


class ScheduleSplitStage(BaseModel):
    """Individual physiological growth stage application in a crop-specific schedule."""
    stage_name: str = Field(..., description="Stage name (e.g. 'Basal (At Sowing)', 'Top Dressing (30 DAS)')")
    timing: str = Field(..., description="Agronomic timing description (e.g. 'At sowing / planting', 'Knee-high stage')")
    timing_das: int = Field(..., ge=0, description="Days After Sowing / Planting (DAS)")
    products: List[ProductAllocationItem] = Field(..., description="Product quantities to apply at this specific stage")
    total_stage_quantity_kg_ha: float = Field(..., ge=0.0, description="Total fertilizer bulk quantity for this stage (kg/ha)")
    n_supplied_kg_ha: float = Field(..., ge=0.0, description="Total N delivered in this stage (kg/ha)")
    p2o5_supplied_kg_ha: float = Field(..., ge=0.0, description="Total P2O5 delivered in this stage (kg/ha)")
    k2o_supplied_kg_ha: float = Field(..., ge=0.0, description="Total K2O delivered in this stage (kg/ha)")


class CropApplicationSchedule(BaseModel):
    """Crop-specific application schedule based on verified agricultural university Package of Practices."""
    crop_name: str = Field(..., description="Crop name for which schedule applies")
    is_schedule_available: bool = Field(..., description="Whether a verified research-backed schedule exists")
    recommendation_source: str = Field(..., description="Authoritative university / institutional research source")
    stages: List[ScheduleSplitStage] = Field(default_factory=list, description="Sequential application stages")
    total_scheduled_product_kg_ha: float = Field(..., ge=0.0, description="Total scheduled product quantity (must equal optimizer total)")
    schedule_advisories: List[str] = Field(default_factory=list, description="Agronomic split guidance, moisture precautions, and placement warnings")


# ===========================================================================
# STAGE 20: UNIFIED API REQUEST & RESPONSE SCHEMAS
# ===========================================================================

class FertilizerRecommendationRequest(BaseModel):
    """
    Validated request schema for unified STCR calculation, commercial product optimization,
    and physiological application split scheduling.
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
                "fym_applied_t_ha": 0.0,
                "strategy": "DAP_UREA_MOP",
                "complex_product_id": None,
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
        description="Agro-climatic zone (e.g. 'Zone 6 (Southern Dry Zone)')"
    )
    soil_type: Optional[str] = Field(
        default="Red Sandy Loam",
        description="Soil texture or soil order (e.g. 'Red Sandy Loam', 'Alfisol')"
    )
    target_yield_t_ha: float = Field(
        ...,
        gt=0.0,
        le=20.0,
        description="Targeted harvested yield in metric tonnes per hectare (t/ha)"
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
    strategy: FertilizerStrategy = Field(
        default=FertilizerStrategy.DAP_UREA_MOP,
        description="Commercial fertilizer product strategy ('DAP_UREA_MOP', 'SSP_UREA_MOP', 'NPK_COMPLEX')"
    )
    complex_product_id: Optional[str] = Field(
        default=None,
        description="Specific NPK complex product ID when strategy is NPK_COMPLEX (e.g. 'NPK_10_26_26', 'NPK_12_32_16')"
    )


class FertilizerRecommendationResponse(BaseModel):
    """
    Unified response payload containing STCR nutrient demand, commercial product allocation,
    nutrient mass balances, and crop-specific application split schedule.
    """
    success: bool = Field(default=True, description="Calculation status indicator")
    crop: str = Field(..., description="Target crop name")
    equation_id: str = Field(..., description="Registered STCR equation ID")
    state: str = Field(..., description="State calibration")
    zone: str = Field(..., description="Agro-climatic zone")
    soil_order: str = Field(..., description="Soil classification order")
    target_yield_t_ha: float = Field(..., description="Target yield in t/ha")
    target_yield_q_ha: float = Field(..., description="Target yield in q/ha")
    fym_applied_t_ha: float = Field(..., description="Farmyard manure applied in t/ha")
    stcr_nutrient_demand: FertilizerNutrientResponse = Field(..., description="Elemental STCR nutrient requirements and statuses")
    product_optimization: ProductOptimizationResult = Field(..., description="Commercial fertilizer product quantities and balances")
    application_schedule: Optional[CropApplicationSchedule] = Field(default=None, description="Crop-specific physiological split application schedule")
    advisories: List[str] = Field(default_factory=list, description="Combined agronomic advisories, warnings, and disclaimers")
    citation: str = Field(..., description="Primary peer-reviewed research citation for equation")


class SupportedCropItem(BaseModel):
    """Metadata for a verified STCR calibrated crop."""
    crop_name: str
    equation_id: str
    botanical_name: str
    state: str
    zone: str
    soil_order: str
    yield_range_t_ha: Tuple[float, float]
    yield_range_q_ha: Tuple[float, float]
    required_nitrogen_method: str
    required_phosphorus_method: str
    required_potassium_method: str
    n_calibration_range_kgha: Tuple[float, float]
    p_calibration_range_kgha: Tuple[float, float]
    k_calibration_range_kgha: Tuple[float, float]
    supports_fym: bool
    citation: str


class SupportedFertilizerCropsResponse(BaseModel):
    """Response payload listing all supported crops, strategies, and products."""
    supported_crops: List[SupportedCropItem]
    supported_strategies: List[str]
    supported_products: List[str]
    total_equations: int
