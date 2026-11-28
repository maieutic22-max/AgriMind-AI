"""
SQLAlchemy Models for Government Schemes & Agricultural Services, and Expert Consultation.
Integrates with Member 4 Central Agentic AI Assistant.
"""

import uuid
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Float, DateTime, ForeignKey, Index
from app.database.base import Base, TimestampMixin


class SchemeApplication(Base, TimestampMixin):
    """
    Tracks an authenticated farmer's government scheme and subsidy applications.
    Enforces multi-tenant user isolation.
    """
    __tablename__ = "scheme_applications"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
    scheme_id = Column(String(100), nullable=False, index=True)
    scheme_name = Column(String(255), nullable=False)
    application_number = Column(String(100), nullable=False, unique=True, index=True)
    applied_date = Column(String(50), nullable=False)
    
    # Status: 'SUBMITTED', 'UNDER_VERIFICATION', 'DOCUMENTS_PENDING', 'APPROVED', 'DISBURSED', 'REJECTED'
    status = Column(String(50), nullable=False, default="UNDER_VERIFICATION", index=True)
    
    beneficiary_name = Column(String(255), nullable=True)
    crop_name = Column(String(100), nullable=True)
    plot_id = Column(String(100), nullable=True)
    requested_subsidy_inr = Column(Float, default=0.0)
    disbursed_amount_inr = Column(Float, default=0.0)
    pending_documents = Column(Text, nullable=True)  # JSON or comma-separated missing docs
    nodal_department = Column(String(255), nullable=True)
    official_portal = Column(String(500), nullable=True)
    notes = Column(Text, nullable=True)

    __table_args__ = (
        Index("ix_scheme_app_user_status", "user_id", "status"),
    )


class ExpertConsultation(Base, TimestampMixin):
    """
    Tracks farmer consultations booked with verified agricultural scientists and agronomists.
    Enforces multi-tenant user isolation.
    """
    __tablename__ = "expert_consultations"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
    expert_id = Column(String(100), nullable=False, index=True)
    expert_name = Column(String(255), nullable=False)
    specialization = Column(String(255), nullable=False)
    institution = Column(String(255), nullable=True)
    
    scheduled_date = Column(String(50), nullable=False, index=True)
    time_slot = Column(String(50), nullable=False)
    
    # Mode: 'VIDEO_CALL', 'AUDIO_CALL', 'IN_PERSON', 'CHAT'
    consultation_type = Column(String(50), nullable=False, default="VIDEO_CALL")
    
    topic = Column(String(255), nullable=False)
    crop_name = Column(String(100), nullable=True)
    problem_description = Column(Text, nullable=True)
    
    # Status: 'CONFIRMED', 'COMPLETED', 'CANCELLED'
    status = Column(String(50), nullable=False, default="CONFIRMED", index=True)
    cancellation_reason = Column(Text, nullable=True)
    
    meeting_link_or_venue = Column(String(500), nullable=True)
    contact_number = Column(String(50), nullable=True)
    fee_inr = Column(Float, default=0.0)

    __table_args__ = (
        Index("ix_consultation_user_status", "user_id", "status"),
        Index("ix_consultation_expert_slot", "expert_id", "scheduled_date", "time_slot"),
    )
