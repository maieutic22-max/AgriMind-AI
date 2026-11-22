import uuid
from sqlalchemy import Column, String, Numeric, ForeignKey, JSON, DateTime
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from app.database.base import Base, TimestampMixin

class Farm(Base, TimestampMixin):
    __tablename__ = "farms"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    user_id = Column(UUID(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    location_name = Column(String(255), nullable=False)
    total_acres = Column(Numeric(10, 2), nullable=False)
    boundary_geojson = Column(JSON, nullable=True)

    owner = relationship("User", back_populates="farms")
    fields = relationship("FarmField", back_populates="farm", cascade="all, delete-orphan")

class FarmField(Base, TimestampMixin):
    __tablename__ = "farm_fields"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    name = Column(String(255), nullable=False)
    area_acres = Column(Numeric(10, 2), nullable=False)
    soil_type = Column(String(100), nullable=True)
    polygon_coords = Column(JSON, nullable=True)
    status = Column(String(50), default="ACTIVE", nullable=False)

    # Relational Agricultural Crop & Soil Parameters
    crop_type = Column(String(100), nullable=True, default="Maize")
    crop_variety = Column(String(100), nullable=True)
    planting_date = Column(DateTime, nullable=True)
    expected_harvest_date = Column(DateTime, nullable=True)
    soil_ph = Column(Numeric(4, 2), nullable=True)
    nitrogen_ratio = Column(Numeric(6, 2), nullable=True)
    phosphorus_ratio = Column(Numeric(6, 2), nullable=True)
    potassium_ratio = Column(Numeric(6, 2), nullable=True)
    irrigation_type = Column(String(100), nullable=True, default="Drip Irrigation")
    irrigation_schedule = Column(String(100), nullable=True)
    soil_moisture_pct = Column(Numeric(5, 2), nullable=True)

    farm = relationship("Farm", back_populates="fields")
