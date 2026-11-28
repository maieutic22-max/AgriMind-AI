"""
FastAPI Routes for Agricultural Expert Consultation.
Provides endpoints for specialist discovery, problem recommendation matching,
real-time availability slot verification, booking, cancellation, and consultation history.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Query, HTTPException, status
from pydantic import BaseModel

from app.schemas.experts import (
    AgriculturalExpertResponse,
    ExpertAvailabilityResponse,
    ExpertConsultationCreate,
    ExpertConsultationResponse
)
from app.modules.experts.experts_service import experts_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/experts", tags=["Agricultural Expert Consultation"])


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


class ProblemRecommendRequest(BaseModel):
    crop: Optional[str] = None
    problem_description: Optional[str] = None
    symptom_keywords: Optional[List[str]] = None


class CancelRequest(BaseModel):
    reason: Optional[str] = "Farmer requested cancellation."


@router.get("", response_model=List[AgriculturalExpertResponse], summary="Search Agricultural Experts")
def list_agricultural_experts(
    specialization: Optional[str] = Query(None, description="Specialization filter (e.g., Pathology, Agronomy)"),
    crop: Optional[str] = Query(None, description="Target crop handled (e.g., Tomato, Paddy)"),
    language: Optional[str] = Query(None, description="Language spoken (Kannada, Hindi, English, etc.)"),
    search: Optional[str] = Query(None, description="Keyword search in name, institution or bio")
):
    return experts_service.search_experts(
        specialization=specialization,
        crop=crop,
        language=language,
        search=search
    )


@router.post("/recommend", response_model=List[AgriculturalExpertResponse], summary="Recommend Specialists for Problem")
def recommend_specialists(payload: ProblemRecommendRequest):
    return experts_service.recommend_specialist_for_problem(
        crop=payload.crop,
        problem_description=payload.problem_description,
        symptom_keywords=payload.symptom_keywords
    )


@router.get("/consultations", response_model=List[ExpertConsultationResponse], summary="Get Farmer's Consultations")
def list_farmer_consultations(
    status: Optional[str] = Query(None, description="Filter by status (BOOKED, COMPLETED, CANCELLED)"),
    user_id: str = Depends(get_current_user_id)
):
    return experts_service.get_farmer_consultations(user_id=user_id, status=status)


@router.post("/consultations", response_model=ExpertConsultationResponse, status_code=status.HTTP_201_CREATED, summary="Book an Expert Consultation")
def book_consultation(
    payload: ExpertConsultationCreate,
    user_id: str = Depends(get_current_user_id)
):
    try:
        return experts_service.book_consultation(user_id=user_id, payload=payload)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.post("/consultations/{consultation_id}/cancel", response_model=ExpertConsultationResponse, summary="Cancel an Expert Consultation")
def cancel_consultation(
    consultation_id: str,
    payload: Optional[CancelRequest] = None,
    user_id: str = Depends(get_current_user_id)
):
    reason = payload.reason if payload else "Farmer requested cancellation."
    try:
        return experts_service.cancel_consultation(
            consultation_id=consultation_id,
            user_id=user_id,
            reason=reason
        )
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )


@router.get("/{expert_id}", response_model=AgriculturalExpertResponse, summary="Get Expert Profile")
def get_expert_profile(expert_id: str):
    expert = experts_service.get_expert_by_id(expert_id)
    if not expert:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Expert '{expert_id}' not found."
        )
    return expert


@router.get("/{expert_id}/availability", response_model=ExpertAvailabilityResponse, summary="Check Real-Time Slot Availability")
def get_expert_availability(
    expert_id: str,
    date: str = Query(..., description="Target date in YYYY-MM-DD format")
):
    try:
        return experts_service.get_expert_availability(expert_id=expert_id, date_str=date)
    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )
