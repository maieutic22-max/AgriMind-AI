import uuid
from datetime import datetime, date
from sqlalchemy import Column, String, Float, ForeignKey, Date, Integer, Text
from sqlalchemy.dialects.postgresql import UUID

from app.database.base import Base, TimestampMixin


class HarvestBatch(Base, TimestampMixin):
    """
    Core harvest batch record for crops harvested from farm fields.
    """
    __tablename__ = "harvest_batches"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=True, index=True)
    lot_code = Column(String(50), nullable=False, unique=True, index=True)
    crop_name = Column(String(100), nullable=False, index=True)
    crop_variety = Column(String(100), nullable=False)
    field_plot = Column(String(100), nullable=False)
    harvest_date = Column(Date, default=date.today, nullable=False)
    expected_quantity = Column(Float, nullable=False, default=0.0)
    actual_quantity = Column(Float, nullable=False, default=0.0)
    unit = Column(String(20), default="Quintals", nullable=False)
    quality_rating = Column(String(50), default="Good", nullable=False)  # Excellent, Good, Fair, Poor
    grade = Column(String(50), default="Grade A", nullable=False)  # Grade A, Grade B, Grade C
    moisture_content = Column(Float, default=12.0, nullable=False)  # Percentage %
    status = Column(String(50), default="HARVESTED", nullable=False, index=True)  # HARVESTED, PROCESSING, STORED, DISPATCHED
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "farm_id": str(self.farm_id) if self.farm_id else None,
            "lot_code": self.lot_code,
            "crop_name": self.crop_name,
            "crop_variety": self.crop_variety,
            "field_plot": self.field_plot,
            "harvest_date": self.harvest_date.isoformat() if self.harvest_date else None,
            "expected_quantity": float(self.expected_quantity),
            "actual_quantity": float(self.actual_quantity),
            "unit": self.unit,
            "quality_rating": self.quality_rating,
            "grade": self.grade,
            "moisture_content": float(self.moisture_content),
            "status": self.status,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class HarvestProcessing(Base, TimestampMixin):
    """
    Post-harvest cleaning, sorting, grading, and packaging records.
    """
    __tablename__ = "harvest_processings"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    batch_id = Column(UUID(as_uuid=True), ForeignKey("harvest_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    activity_type = Column(String(50), nullable=False)  # CLEANING, SORTING_GRADING, PACKAGING, DRYING
    activity_date = Column(Date, default=date.today, nullable=False)
    input_quantity = Column(Float, nullable=False, default=0.0)
    output_quantity = Column(Float, nullable=False, default=0.0)
    waste_quantity = Column(Float, nullable=False, default=0.0)
    packaging_type = Column(String(100), nullable=True)  # Jute Bags 50kg, Plastic Crates 20kg, Gunny Bags, Boxes
    units_packed = Column(Integer, default=0, nullable=False)
    operator_name = Column(String(100), nullable=False)
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "batch_id": str(self.batch_id),
            "activity_type": self.activity_type,
            "activity_date": self.activity_date.isoformat() if self.activity_date else None,
            "input_quantity": float(self.input_quantity),
            "output_quantity": float(self.output_quantity),
            "waste_quantity": float(self.waste_quantity),
            "packaging_type": self.packaging_type,
            "units_packed": int(self.units_packed),
            "operator_name": self.operator_name,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class HarvestStorage(Base, TimestampMixin):
    """
    Storage location and stored quantity for crop inventory.
    """
    __tablename__ = "harvest_storages"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    batch_id = Column(UUID(as_uuid=True), ForeignKey("harvest_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    facility_name = Column(String(150), nullable=False)  # On-Farm Barn Silo 1, APMC Godown 4, Nashik Cold Chain
    facility_type = Column(String(50), default="WAREHOUSE", nullable=False)  # ON_FARM, WAREHOUSE, COLD_STORAGE, SILO
    storage_location = Column(String(100), nullable=False)  # Bin B-12, Section 4, Bay 2
    stored_quantity = Column(Float, nullable=False, default=0.0)
    current_quantity = Column(Float, nullable=False, default=0.0)
    storage_date = Column(Date, default=date.today, nullable=False)
    temperature_c = Column(Float, nullable=True)
    humidity_pct = Column(Float, nullable=True)
    status = Column(String(50), default="STORED", nullable=False)  # STORED, PARTIALLY_DISPATCHED, EMPTY
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "batch_id": str(self.batch_id),
            "facility_name": self.facility_name,
            "facility_type": self.facility_type,
            "storage_location": self.storage_location,
            "stored_quantity": float(self.stored_quantity),
            "current_quantity": float(self.current_quantity),
            "storage_date": self.storage_date.isoformat() if self.storage_date else None,
            "temperature_c": float(self.temperature_c) if self.temperature_c is not None else None,
            "humidity_pct": float(self.humidity_pct) if self.humidity_pct is not None else None,
            "status": self.status,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class HarvestMovement(Base, TimestampMixin):
    """
    Audit trail of crop movement across field, processing, storage, and market.
    """
    __tablename__ = "harvest_movements"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    batch_id = Column(UUID(as_uuid=True), ForeignKey("harvest_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    movement_type = Column(String(50), nullable=False)  # INTAKE, TRANSFER, DISPATCH, DISCARD
    movement_date = Column(Date, default=date.today, nullable=False)
    source_location = Column(String(150), nullable=False)
    destination_location = Column(String(150), nullable=False)
    quantity = Column(Float, nullable=False)
    unit = Column(String(20), default="Quintals", nullable=False)
    vehicle_transport_id = Column(String(100), nullable=True)
    transporter_contact = Column(String(150), nullable=True)
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "batch_id": str(self.batch_id),
            "movement_type": self.movement_type,
            "movement_date": self.movement_date.isoformat() if self.movement_date else None,
            "source_location": self.source_location,
            "destination_location": self.destination_location,
            "quantity": float(self.quantity),
            "unit": self.unit,
            "vehicle_transport_id": self.vehicle_transport_id,
            "transporter_contact": self.transporter_contact,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class HarvestLoss(Base, TimestampMixin):
    """
    Record of post-harvest losses, root causes, and preventive actions.
    """
    __tablename__ = "harvest_losses"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    batch_id = Column(UUID(as_uuid=True), ForeignKey("harvest_batches.id", ondelete="CASCADE"), nullable=False, index=True)
    loss_stage = Column(String(50), nullable=False)  # HARVESTING, CLEANING_SORTING, STORAGE, TRANSIT
    loss_quantity = Column(Float, nullable=False)
    unit = Column(String(20), default="Quintals", nullable=False)
    loss_reason = Column(String(150), nullable=False)  # Mechanical damage, Rot/Fungus, Rodents/Pests, Moisture, Spillage
    recorded_date = Column(Date, default=date.today, nullable=False)
    preventive_measure = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "batch_id": str(self.batch_id),
            "loss_stage": self.loss_stage,
            "loss_quantity": float(self.loss_quantity),
            "unit": self.unit,
            "loss_reason": self.loss_reason,
            "recorded_date": self.recorded_date.isoformat() if self.recorded_date else None,
            "preventive_measure": self.preventive_measure,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
