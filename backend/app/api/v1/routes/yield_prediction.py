"""
FastAPI Routes for Crop Yield Prediction
Module: Crop Yield Prediction (Member 2)
Endpoints:
- POST /api/v1/yield/predict: Predicts continuous crop yield in tonnes per hectare (t/ha)
- GET  /api/v1/yield/supported-features: Supported crops, states, seasons, and valid input boundaries
"""

from fastapi import APIRouter, Depends, HTTPException, status
from app.schemas.yield_prediction import (
    CropYieldPredictRequest,
    CropYieldResponse,
    SupportedFeaturesResponse
)
from app.modules.yield_prediction.service import (
    CropYieldService,
    get_crop_yield_service,
    ModelLoadError,
    UnsupportedCropError,
    UnsupportedStateError,
    UnsupportedSeasonError
)
from app.core.logging import logger

router = APIRouter(prefix="/yield", tags=["Crop Yield Prediction (Member 2)"])


@router.get(
    "/supported-features",
    response_model=SupportedFeaturesResponse,
    status_code=status.HTTP_200_OK,
    summary="List Supported Yield Prediction Crops, States, and Feature Metadata",
    response_description="All 53 recognized crops, 30 Indian states, 6 cropping seasons, and empirical numerical ranges."
)
def get_supported_features(
    service: CropYieldService = Depends(get_crop_yield_service)
) -> SupportedFeaturesResponse:
    """
    Returns valid categories and feature boundaries for the Crop Yield Prediction engine.
    Allows frontend dropdowns and API consumers to inspect supported inputs before making predictions.
    """
    try:
        return service.get_supported_features()
    except Exception as e:
        logger.error(f"Error retrieving supported yield features: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "METADATA_RETRIEVAL_ERROR", "message": str(e)}
        )


@router.post(
    "/predict",
    response_model=CropYieldResponse,
    status_code=status.HTTP_200_OK,
    summary="Predict Crop Yield in Metric Tonnes per Hectare (t/ha)",
    response_description="Continuous yield estimate with domain boundary warnings, input summary, and non-fabricated agronomic interpretation."
)
def predict_crop_yield(
    request: CropYieldPredictRequest,
    service: CropYieldService = Depends(get_crop_yield_service)
) -> CropYieldResponse:
    """
    Submits crop species, state, season, crop year, annual rainfall, and intensive fertilizer/pesticide
    application rates to the trained XGBoost regression model.

    **Anti-Leakage Safeguard**:
    - Absolute `Production` is strictly prohibited as an input.
    - Fertilizer and pesticide rates are accepted per hectare (kg/ha) rather than raw totals.

    **Output**:
    - Continuous predicted crop yield in metric tonnes per hectare (t/ha).
    - Agronomic domain validation warnings (e.g. extreme precipitation or excessive fertilizer).
    - Scientific interpretation and explicit temporal context regarding pre-sowing vs in-season estimations.
    """
    try:
        return service.predict(request)
    except ModelLoadError as e:
        logger.error(f"Crop yield model unavailable: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MODEL_UNAVAILABLE",
                "message": str(e)
            }
        )
    except (UnsupportedCropError, UnsupportedStateError, UnsupportedSeasonError) as e:
        logger.warning(f"Validation rejection in yield prediction: {e}")
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail={
                "code": "UNSUPPORTED_INPUT_FEATURE",
                "message": str(e)
            }
        )
    except Exception as e:
        logger.error(f"Crop yield prediction inference error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "INFERENCE_ERROR",
                "message": "An unexpected error occurred during crop yield prediction.",
                "details": [str(e)]
            }
        )
