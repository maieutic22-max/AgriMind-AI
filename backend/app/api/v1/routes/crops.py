"""
FastAPI Routes for Crop Intelligence
Module: Crop Intelligence (Member 2)
Endpoint: POST /api/v1/crops/recommend
"""

from fastapi import APIRouter, Depends, HTTPException, status
from app.schemas.crops import (
    CropRecommendationRequest,
    CropRecommendationResponse
)
from app.modules.crop_intelligence.service import (
    CropRecommendationService,
    get_crop_recommendation_service,
    ModelLoadError
)
from app.core.logging import logger

router = APIRouter(prefix="/crops", tags=["Crop Intelligence (Member 2)"])


@router.post(
    "/recommend",
    response_model=CropRecommendationResponse,
    status_code=status.HTTP_200_OK,
    summary="Evaluate Soil & Climate Parameters for ML Crop Recommendation",
    response_description="Ranked Top-3 and Top-5 recommended crops with confidence scores and agronomic rationale."
)
def recommend_crops(
    request: CropRecommendationRequest,
    service: CropRecommendationService = Depends(get_crop_recommendation_service)
) -> CropRecommendationResponse:
    """
    Submits soil N-P-K nutrient parameters, soil pH, ambient temperature, relative humidity,
    and precipitation to the trained Random Forest classifier.

    - **nitrogen**: Soil Nitrogen (N) content in kg/ha (0 - 300)
    - **phosphorus**: Soil Phosphorus (P) content in kg/ha (0 - 300)
    - **potassium**: Soil Potassium (K) content in kg/ha (0 - 300)
    - **temperature**: Temperature in °C (-10 to 60)
    - **humidity**: Relative humidity percentage (0 - 100)
    - **ph**: Soil pH (0 - 14)
    - **rainfall**: Precipitation in mm (0 - 2000)

    Returns:
    - Top recommended crop
    - Top-3 alternatives with probability scores
    - Top-5 alternatives with probability scores
    - Grounded agronomic rationale
    """
    try:
        return service.recommend(request)
    except ModelLoadError as e:
        logger.error(f"Crop model unavailable: {e}")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail={
                "code": "MODEL_UNAVAILABLE",
                "message": str(e)
            }
        )
    except Exception as e:
        logger.error(f"Crop recommendation inference error: {e}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={
                "code": "INFERENCE_ERROR",
                "message": "An error occurred during crop recommendation inference.",
                "details": [str(e)]
            }
        )
