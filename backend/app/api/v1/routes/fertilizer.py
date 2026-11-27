"""
FastAPI Routes for Fertilizer Recommendation Engine.
Module: Fertilizer Recommendation Engine (Member 2 - Stage 20)
Endpoints:
- POST /api/v1/fertilizer/recommend: Unified STCR demand, commercial product allocation & split scheduling.
- GET  /api/v1/fertilizer/supported-crops: Supported crops, calibration ranges, extractant methods & products.
"""

from typing import List, Optional, Dict, Any
from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.schemas.fertilizer import (
    FertilizerNutrientRequest,
    FertilizerNutrientResponse,
)
from app.schemas.fertilizer_products import (
    FertilizerRecommendationRequest,
    FertilizerRecommendationResponse,
    SupportedCropItem,
    SupportedFertilizerCropsResponse,
    FertilizerStrategy,
)
from app.modules.fertilizer_engine.service import (
    FertilizerNutrientEngine,
    UnsupportedCropError,
    UnsupportedRegionError,
    SoilMethodMismatchError,
    YieldTargetBoundaryError,
    SoilNutrientBoundaryError,
)
from app.modules.fertilizer_engine.registry import STCREquationRegistry
from app.modules.fertilizer_engine.product_registry import FertilizerProductRegistry
from app.modules.fertilizer_engine.product_optimizer import CommercialProductOptimizer
from app.modules.fertilizer_engine.application_schedule import ApplicationSchedulingEngine
from app.core.security import decode_access_token
from app.core.logging import logger

router = APIRouter(prefix="/fertilizer", tags=["Fertilizer Intelligence (Member 2)"])

# Optional Bearer Token Authentication Dependency
security = HTTPBearer(auto_error=False)


def get_current_user_optional(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security)
) -> Optional[dict]:
    """
    Optional authentication dependency.
    Validates JWT bearer token if provided, while allowing public farmer access.
    """
    if credentials and credentials.scheme.lower() == "bearer":
        payload = decode_access_token(credentials.credentials)
        if payload:
            return payload
    return None


@router.get(
    "/supported-crops",
    response_model=SupportedFertilizerCropsResponse,
    status_code=status.HTTP_200_OK,
    summary="List Supported Fertilizer Recommendation Crops, Calibration Boundaries, and Soil Methods",
    response_description="Verified Grade A STCR crops, regional calibrations, required analytical soil extractants, and commercial products."
)
def get_supported_crops(
    current_user: Optional[dict] = Depends(get_current_user_optional)
) -> SupportedFertilizerCropsResponse:
    """
    Returns registered Grade A Soil Test Crop Response (STCR) crops, Karnataka agro-climatic zones,
    target yield boundaries, physical soil limits, required extractant methods (Bray-1 vs Olsen),
    and available commercial fertilizer products.
    """
    try:
        equations = STCREquationRegistry.list_all_equations()
        crop_items: List[SupportedCropItem] = []

        for eq in equations:
            crop_items.append(
                SupportedCropItem(
                    crop_name=eq.crop_name,
                    equation_id=eq.equation_id,
                    botanical_name=eq.botanical_name,
                    state=eq.state,
                    zone=eq.zone,
                    soil_order=eq.soil_order,
                    yield_range_t_ha=eq.yield_bounds_t_ha,
                    yield_range_q_ha=eq.yield_bounds_q_ha,
                    required_nitrogen_method=eq.required_nitrogen_method.value,
                    required_phosphorus_method=eq.required_phosphorus_method.value,
                    required_potassium_method=eq.required_potassium_method.value,
                    n_calibration_range_kgha=eq.n_calibration_range_kgha,
                    p_calibration_range_kgha=eq.p_calibration_range_kgha,
                    k_calibration_range_kgha=eq.k_calibration_range_kgha,
                    supports_fym=eq.supports_fym,
                    citation=eq.citation,
                )
            )

        strategies = [s.value for s in FertilizerStrategy]
        products = FertilizerProductRegistry.list_product_ids()

        return SupportedFertilizerCropsResponse(
            supported_crops=crop_items,
            supported_strategies=strategies,
            supported_products=products,
            total_equations=len(crop_items),
        )
    except Exception as e:
        logger.error(f"Error retrieving supported fertilizer metadata: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "METADATA_RETRIEVAL_ERROR",
                "message": "An error occurred while retrieving supported fertilizer crop metadata."
            }
        )


@router.post(
    "/recommend",
    response_model=FertilizerRecommendationResponse,
    status_code=status.HTTP_200_OK,
    summary="Calculate STCR Nutrient Demand, Commercial Fertilizer Products, and Split Application Schedule",
    response_description="Unified recommendation payload with STCR elemental requirements, commercial product allocations, nutrient mass balances, and application split schedule."
)
def recommend_fertilizer(
    request: FertilizerRecommendationRequest,
    current_user: Optional[dict] = Depends(get_current_user_optional)
) -> FertilizerRecommendationResponse:
    """
    Submits soil testing laboratory results (N, P, K), analytical extractant methods, target harvested yield,
    and farmyard manure (FYM) management to the verified STCR calculation engine.

    **Execution Pipeline:**
    1. **STCR Demand Calculation:** Determines exact elemental N, P2O5, and K2O requirements using Stage 16.3 peer-reviewed equations.
    2. **Zero-Dose & Status Discrimination:** Enforces Stage 17.3 three-tier disposition taxonomy (APPLICATION_REQUIRED, CALCULATED_ZERO_DOSE, UNCALIBRATED_EXTRAPOLATION).
    3. **Commercial Product Optimization:** Converts elemental targets into practical commercial fertilizer products (DAP, Urea, MOP, SSP, or NPK complexes) with exact nitrogen credit offsets and mass-balance auditing.
    4. **Application Split Scheduling:** Generates physiological growth-stage application timings and split quantities strictly calibrated to UAS Bengaluru Package of Practices.
    """
    engine = FertilizerNutrientEngine.get_instance()

    try:
        # Step 1: STCR Nutrient Demand Calculation
        stcr_request = FertilizerNutrientRequest(
            crop=request.crop,
            state=request.state,
            zone=request.zone,
            soil_type=request.soil_type,
            target_yield_t_ha=request.target_yield_t_ha,
            soil_nitrogen_kgha=request.soil_nitrogen_kgha,
            soil_phosphorus_kgha=request.soil_phosphorus_kgha,
            soil_potassium_kgha=request.soil_potassium_kgha,
            nitrogen_method=request.nitrogen_method,
            phosphorus_method=request.phosphorus_method,
            potassium_method=request.potassium_method,
            fym_applied_t_ha=request.fym_applied_t_ha,
        )
        stcr_res = engine.calculate_nutrient_demand(stcr_request)

        # Step 2: Commercial Product Optimization
        opt_res = CommercialProductOptimizer.optimize(
            target_n_kg_ha=stcr_res.nitrogen.recommended_dose_kgha,
            target_p2o5_kg_ha=stcr_res.phosphorus.recommended_dose_kgha,
            target_k2o_kg_ha=stcr_res.potassium.recommended_dose_kgha,
            strategy=request.strategy,
            complex_product_id=request.complex_product_id,
        )

        # Step 3: Application Split Scheduling
        sched_res = ApplicationSchedulingEngine.generate_schedule(
            crop_name=stcr_res.crop,
            optimization_result=opt_res,
        )

        # Step 4: Consolidated Agronomic Advisories
        combined_advisories: List[str] = []
        combined_advisories.extend(stcr_res.warnings)
        combined_advisories.extend(opt_res.advisories)
        combined_advisories.extend(sched_res.schedule_advisories)

        return FertilizerRecommendationResponse(
            success=True,
            crop=stcr_res.crop,
            equation_id=stcr_res.equation_id,
            state=stcr_res.state,
            zone=stcr_res.zone,
            soil_order=stcr_res.soil_order,
            target_yield_t_ha=stcr_res.target_yield_t_ha,
            target_yield_q_ha=stcr_res.target_yield_q_ha,
            fym_applied_t_ha=stcr_res.fym_applied_t_ha,
            stcr_nutrient_demand=stcr_res,
            product_optimization=opt_res,
            application_schedule=sched_res,
            advisories=combined_advisories,
            citation=stcr_res.citation,
        )

    except UnsupportedCropError as e:
        logger.warning(f"Unsupported crop requested: {e.details.get('requested_crop')}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "UNSUPPORTED_CROP",
                "message": e.message,
                "details": e.details,
            }
        )
    except UnsupportedRegionError as e:
        logger.warning(f"Unsupported region requested: {e.details.get('requested_state')}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "UNSUPPORTED_REGION",
                "message": e.message,
                "details": e.details,
            }
        )
    except SoilMethodMismatchError as e:
        logger.warning(f"Soil test method mismatch: {e.details}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "SOIL_METHOD_MISMATCH",
                "message": e.message,
                "details": e.details,
            }
        )
    except YieldTargetBoundaryError as e:
        logger.warning(f"Yield target out of bounds: {e.details}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "YIELD_TARGET_OUT_OF_BOUNDS",
                "message": e.message,
                "details": e.details,
            }
        )
    except SoilNutrientBoundaryError as e:
        logger.warning(f"Soil nutrient out of bounds: {e.details}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "SOIL_NUTRIENT_OUT_OF_BOUNDS",
                "message": e.message,
                "details": e.details,
            }
        )
    except ValueError as e:
        logger.warning(f"Invalid input parameter in fertilizer request: {e}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "INVALID_FERTILIZER_INPUT",
                "message": str(e),
            }
        )
    except Exception as e:
        logger.error(f"Unhandled fertilizer recommendation error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "FERTILIZER_RECOMMENDATION_ERROR",
                "message": "An unexpected error occurred during fertilizer recommendation calculation."
            }
        )
