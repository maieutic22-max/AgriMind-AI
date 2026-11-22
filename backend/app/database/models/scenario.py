import uuid
from sqlalchemy import Column, String, Numeric, ForeignKey, JSON, DateTime, Boolean, Text
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database.base import Base, TimestampMixin

class WhatIfScenario(Base, TimestampMixin):
    __tablename__ = "what_if_scenarios"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    plot_id = Column(UUID(as_uuid=True), ForeignKey("farm_fields.id", ondelete="SET NULL"), nullable=True, index=True)

    name = Column(String(255), nullable=False)
    description = Column(Text, nullable=True)

    # Agronomic Scenario Inputs
    crop_type = Column(String(100), nullable=False)
    crop_variety = Column(String(100), nullable=True)
    area_acres = Column(Numeric(10, 2), nullable=False)
    planting_date = Column(DateTime(timezone=True), nullable=True)
    irrigation_type = Column(String(100), nullable=True, default="Drip Irrigation")
    soil_type = Column(String(100), nullable=True)

    # Granular Financial Assumptions (Hypothetical)
    is_cost_per_acre = Column(Boolean, default=True, nullable=False)
    seed_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    fertilizer_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    pesticide_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    labour_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    irrigation_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    machinery_cost = Column(Numeric(12, 2), default=0.0, nullable=False)
    other_cost = Column(Numeric(12, 2), default=0.0, nullable=False)

    # Production & Market Price Assumptions
    expected_yield_per_acre = Column(Numeric(10, 2), nullable=True)
    expected_selling_price_per_qtl = Column(Numeric(12, 2), nullable=True)

    # Baseline snapshot for quick comparison
    baseline_snapshot = Column(JSON, nullable=True)

    # Additional custom parameters
    parameters = Column(JSON, nullable=True)

    # Relationships
    user = relationship("User", foreign_keys=[user_id])
    farm = relationship("Farm", foreign_keys=[farm_id])
    plot = relationship("FarmField", foreign_keys=[plot_id])

