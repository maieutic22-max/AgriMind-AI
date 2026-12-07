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
    layout_config = Column(JSON, nullable=True)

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
    crop_type = Column(String(100), nullable=True, default=None)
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
    pump_discharge_lph = Column(Numeric(8, 2), nullable=True)  # Water discharge rate in Litres per Hour
    last_irrigated_at = Column(DateTime, nullable=True)
    rotation_deg = Column(Numeric(6, 2), nullable=True, default=0)
    row_spacing_m = Column(Numeric(4, 2), nullable=True, default=0.8)
    row_direction_deg = Column(Numeric(6, 2), nullable=True, default=0)

    # Real-world WGS84 GPS boundary strictly for satellite comparison (distinct from Digital Twin local meters)
    gps_boundary_geojson = Column(JSON, nullable=True)
    gps_boundary_hash = Column(String(64), nullable=True, index=True)
    gps_boundary_label = Column(String(255), nullable=True)

    farm = relationship("Farm", back_populates="fields")
    irrigation_records = relationship("IrrigationRecord", back_populates="field", cascade="all, delete-orphan", order_by="desc(IrrigationRecord.applied_at)")
    satellite_scans = relationship("SatelliteScan", back_populates="field", cascade="all, delete-orphan", order_by="desc(SatelliteScan.created_at)")


class IrrigationRecord(Base, TimestampMixin):
    """
    Log of actual irrigation water application for a farm field.
    Tracks water quantity in litres and mm, method, duration, and soil moisture response.
    """
    __tablename__ = "irrigation_records"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    field_id = Column(UUID(as_uuid=True), ForeignKey("farm_fields.id", ondelete="CASCADE"), nullable=False, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=False, index=True)
    water_applied_litres = Column(Numeric(12, 2), nullable=False)
    water_applied_mm = Column(Numeric(8, 2), nullable=False)
    duration_minutes = Column(Numeric(6, 1), nullable=True)
    irrigation_method = Column(String(100), nullable=False, default="Drip Irrigation")
    source = Column(String(50), nullable=False, default="MANUAL")  # MANUAL, SMART_RECOMMENDATION, SCHEDULED
    applied_at = Column(DateTime, nullable=False)
    notes = Column(String(500), nullable=True)
    soil_moisture_before = Column(Numeric(5, 2), nullable=True)
    soil_moisture_after = Column(Numeric(5, 2), nullable=True)

    field = relationship("FarmField", back_populates="irrigation_records")
    farm = relationship("Farm")
