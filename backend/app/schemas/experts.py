"""
Pydantic Schemas for Expert Consultation Module.
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class AgriculturalExpertResponse(BaseModel):
    expert_id: str
    name: str
    title: str
    specialization: str
    institution: str
    crops_handled: List[str]
    location_district: str
    location_state: str
    experience_years: int
    languages_spoken: List[str]
    consultation_methods: List[str]
    fee_inr: float = 0.0
    available_days: List[str]
    available_time_slots: List[str]
    rating: float = 5.0
    total_consultations: int = 0
    bio: str


class ExpertAvailabilityResponse(BaseModel):
    expert_id: str
    expert_name: str
    date: str
    is_available_on_day: bool
    available_slots: List[str]
    booked_slots: List[str]


class ExpertConsultationCreate(BaseModel):
    expert_id: str
    scheduled_date: str
    time_slot: str
    topic: str
    consultation_type: Optional[str] = "VIDEO_CALL"
    crop_name: Optional[str] = None
    problem_description: Optional[str] = None


class ExpertConsultationResponse(BaseModel):
    id: str
    user_id: str
    expert_id: str
    expert_name: str
    specialization: str
    scheduled_date: str
    time_slot: str
    consultation_type: str
    topic: str
    crop_name: Optional[str] = None
    problem_description: Optional[str] = None
    status: str
    cancellation_reason: Optional[str] = None
    meeting_link_or_venue: Optional[str] = None
    contact_number: Optional[str] = None
    fee_inr: float = 0.0
