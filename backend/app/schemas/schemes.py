"""
Pydantic Schemas for Government Schemes & Agricultural Services.
"""

from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class GovernmentSchemeResponse(BaseModel):
    scheme_id: str
    name: str
    short_name: str
    nodal_ministry: str
    category: str  # DIRECT_BENEFIT, SUBSIDY, IRRIGATION, ORGANIC, EQUIPMENT, CREDIT, INSURANCE
    description: str
    financial_benefit: str
    eligibility_criteria: List[str]
    max_land_holding_acres: Optional[float] = None
    eligible_states: List[str]
    eligible_crops: List[str]
    required_documents: List[str]
    application_steps: List[str]
    official_portal_url: str
    helpline_number: Optional[str] = None
    application_deadline: Optional[str] = None


class SchemeEligibilityCheckResult(BaseModel):
    scheme_id: str
    scheme_name: str
    is_eligible: bool
    eligibility_summary: str
    satisfied_criteria: List[str]
    unsatisfied_criteria: List[str]
    missing_farmer_data: List[str]
    recommended_action: str
    disclaimer: str = "The final eligibility decision belongs to the responsible government authority."


class SchemeApplicationCreate(BaseModel):
    scheme_id: str
    beneficiary_name: Optional[str] = None
    crop_name: Optional[str] = None
    plot_id: Optional[str] = None
    requested_subsidy_inr: Optional[float] = 0.0
    notes: Optional[str] = None


class SchemeApplicationResponse(BaseModel):
    id: str
    user_id: str
    scheme_id: str
    scheme_name: str
    application_number: str
    applied_date: str
    status: str
    requested_subsidy_inr: float = 0.0
    disbursed_amount_inr: float = 0.0
    pending_documents: Optional[str] = None
    nodal_department: Optional[str] = None
    official_portal: Optional[str] = None
    notes: Optional[str] = None


class AgriculturalServiceItem(BaseModel):
    service_id: str
    title: str
    category: str
    description: str
    provider: str
    cost: str
    how_to_access: str
    contact_or_link: str
