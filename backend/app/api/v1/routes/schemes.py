"""
FastAPI Routes for Government Schemes & Agricultural Services.
Provides endpoints for scheme discovery, eligibility assessment, application guidance,
services catalog, and application tracking.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Query, HTTPException, status
from pydantic import BaseModel

from app.schemas.schemes import (
    GovernmentSchemeResponse,
    SchemeEligibilityCheckResult,
    SchemeApplicationCreate,
    SchemeApplicationResponse,
    AgriculturalServiceItem
)
from app.modules.schemes.schemes_service import schemes_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/schemes", tags=["Government Schemes & Agricultural Services"])


def get_current_user_id(
    authorization: Optional[str] = Header(None),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id")
) -> str:
    """Extracts authenticated user_id from token or header, defaults to 'default-farmer'."""
    if x_user_id:
        return x_user_id
    if authorization and authorization.startswith("Bearer "):
        token = authorization.split(" ")[1]
        payload = decode_access_token(token)
        if payload and payload.get("sub"):
            return payload.get("sub")
    return "default-farmer"


class EligibilityCheckRequest(BaseModel):
    scheme_id: str
    land_holding_acres: Optional[float] = None
    state: Optional[str] = None
    crops: Optional[List[str]] = None


@router.get("", response_model=List[GovernmentSchemeResponse], summary="List & Search Government Schemes")
def list_government_schemes(
    category: Optional[str] = Query(None, description="DIRECT_BENEFIT, SUBSIDY, IRRIGATION, ORGANIC, EQUIPMENT, CREDIT, INSURANCE"),
    search: Optional[str] = Query(None, description="Search term in name or description"),
    state: Optional[str] = Query(None, description="State filter (e.g., Karnataka)"),
    crop: Optional[str] = Query(None, description="Crop filter (e.g., Paddy)")
):
    return schemes_service.search_schemes(category=category, search=search, state=state, crop=crop)


@router.get("/services", response_model=List[AgriculturalServiceItem], summary="List Agricultural Services")
def list_agricultural_services(
    category: Optional[str] = Query(None, description="SOIL_TESTING, SEED_TESTING, AGRI_CLINIC, CUSTOM_HIRING, KVK_TRAINING"),
    search: Optional[str] = Query(None, description="Keyword search in service title or description")
):
    return schemes_service.search_services(category=category, search=search)


@router.get("/applications", response_model=List[SchemeApplicationResponse], summary="List Farmer Scheme Applications")
def list_farmer_applications(
    status: Optional[str] = Query(None, description="Filter by status (UNDER_VERIFICATION, APPROVED, DISBURSED, REJECTED)"),
    user_id: str = Depends(get_current_user_id)
):
    return schemes_service.get_farmer_applications(user_id=user_id, status=status)


@router.post("/applications", response_model=SchemeApplicationResponse, status_code=status.HTTP_201_CREATED, summary="Submit Scheme Application for Tracking")
def submit_scheme_application(
    payload: SchemeApplicationCreate,
    user_id: str = Depends(get_current_user_id)
):
    return schemes_service.create_scheme_application(user_id=user_id, payload=payload)


@router.post("/eligibility", response_model=SchemeEligibilityCheckResult, summary="Check Eligibility with Farmer Memory")
def check_scheme_eligibility(
    payload: EligibilityCheckRequest,
    user_id: str = Depends(get_current_user_id)
):
    return schemes_service.check_eligibility(
        scheme_id=payload.scheme_id,
        user_id=user_id,
        land_holding_acres=payload.land_holding_acres,
        state=payload.state,
        crops=payload.crops
    )


@router.get("/{scheme_id}", response_model=GovernmentSchemeResponse, summary="Get Government Scheme Details")
def get_scheme_by_id(scheme_id: str):
    scheme = schemes_service.get_scheme_by_id(scheme_id)
    if not scheme:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Scheme '{scheme_id}' not found in registry."
        )
    return scheme


@router.get("/{scheme_id}/guidance", summary="Get Application Guidance & Required Documents")
def get_scheme_guidance(scheme_id: str):
    guidance = schemes_service.get_application_guidance(scheme_id)
    if not guidance:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Scheme '{scheme_id}' guidance not found."
        )
    return guidance
