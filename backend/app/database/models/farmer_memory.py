"""
SQLAlchemy Models for Persistent Farmer Memory (Member 4 - D29).

Maintains structured, useful agricultural facts explicitly shared by farmers
across different conversations, completely isolated by user_id.
"""

import uuid
from typing import Dict, Any, Optional
from datetime import datetime, timezone
from sqlalchemy import Column, String, Text, Float, Boolean, UniqueConstraint
from app.database.base import Base, TimestampMixin


class FarmerMemory(Base, TimestampMixin):
    __tablename__ = "farmer_memories"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
    
    # Categories: 'farm_details', 'crop_details', 'farming_preferences', 'agricultural_history'
    category = Column(String(50), nullable=False, index=True)
    
    # Keys: 'cultivated_crops', 'land_area', 'farm_location', 'soil_type', 'irrigation_type', etc.
    key = Column(String(100), nullable=False, index=True)
    
    # Value: The extracted fact (e.g. 'Tomato, Ragi', '2 acres', 'Red Sandy Loam')
    value = Column(Text, nullable=False)
    
    # Source provenance
    source_conversation_id = Column(String(36), nullable=True)
    confidence = Column(Float, default=1.0, nullable=False)
    verification_status = Column(String(20), default="VERIFIED", nullable=False)

    __table_args__ = (
        UniqueConstraint("user_id", "key", name="uq_user_memory_key"),
    )

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "category": self.category,
            "key": self.key,
            "value": self.value,
            "source_conversation_id": self.source_conversation_id,
            "confidence": self.confidence,
            "verification_status": self.verification_status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }


class FarmerMemorySettings(Base, TimestampMixin):
    __tablename__ = "farmer_memory_settings"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), unique=True, nullable=False, index=True)
    auto_memory_enabled = Column(Boolean, default=True, nullable=False)

    def to_dict(self) -> Dict[str, Any]:
        return {
            "id": self.id,
            "user_id": self.user_id,
            "auto_memory_enabled": self.auto_memory_enabled,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }
