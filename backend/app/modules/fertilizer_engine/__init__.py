"""
Fertilizer Recommendation Engine Module (Member 2 - Stage 17)
Provides Soil Test Crop Response (STCR) targeted yield nutrient calculations
based exclusively on Grade A peer-reviewed calibrations.
"""

from app.schemas.fertilizer import (
    NutrientDispositionStatus,
    NutrientDoseStatus,
)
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
from app.modules.fertilizer_engine.registry import (
    STCREquationRegistry,
    STCREquationDefinition,
)
from app.modules.fertilizer_engine.service import (
    FertilizerNutrientEngine,
    FertilizerEngineError,
    UnsupportedCropError,
    UnsupportedRegionError,
    SoilMethodMismatchError,
    YieldTargetBoundaryError,
    SoilNutrientBoundaryError,
)
from app.modules.fertilizer_engine.product_registry import FertilizerProductRegistry
from app.modules.fertilizer_engine.product_optimizer import CommercialProductOptimizer
from app.modules.fertilizer_engine.application_schedule import ApplicationSchedulingEngine

__all__ = [
    "STCREquationRegistry",
    "STCREquationDefinition",
    "FertilizerNutrientEngine",
    "FertilizerEngineError",
    "UnsupportedCropError",
    "UnsupportedRegionError",
    "SoilMethodMismatchError",
    "YieldTargetBoundaryError",
    "SoilNutrientBoundaryError",
    "NutrientDispositionStatus",
    "NutrientDoseStatus",
    "FertilizerStrategy",
    "FertilizerProductGrade",
    "ProductAllocationItem",
    "NutrientBalance",
    "ProductOptimizationResult",
    "ScheduleSplitStage",
    "CropApplicationSchedule",
    "FertilizerProductRegistry",
    "CommercialProductOptimizer",
    "ApplicationSchedulingEngine",
]
