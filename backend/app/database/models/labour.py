import uuid
from datetime import datetime, date
from sqlalchemy import Column, String, Float, ForeignKey, Date, Integer, Text
from sqlalchemy.dialects.postgresql import UUID

from app.database.base import Base, TimestampMixin


class LabourWorker(Base, TimestampMixin):
    """
    Registered farm worker / agricultural labourer.
    """
    __tablename__ = "labour_workers"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=True, index=True)
    name = Column(String(150), nullable=False, index=True)
    phone = Column(String(20), nullable=False)
    gender = Column(String(20), default="Male", nullable=False)
    role = Column(String(100), default="General Field Labour", nullable=False)  # Weeder, Harvester, Sprayer, Tractor Driver, Sower, Supervisor
    daily_wage_rate = Column(Float, nullable=False, default=450.0)  # Standard ₹ / day
    emergency_contact = Column(String(150), nullable=True)
    address_village = Column(String(150), nullable=False)
    status = Column(String(20), default="ACTIVE", nullable=False, index=True)  # ACTIVE, INACTIVE
    join_date = Column(Date, default=date.today, nullable=False)
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "farm_id": str(self.farm_id) if self.farm_id else None,
            "name": self.name,
            "phone": self.phone,
            "gender": self.gender,
            "role": self.role,
            "daily_wage_rate": float(self.daily_wage_rate),
            "emergency_contact": self.emergency_contact,
            "address_village": self.address_village,
            "status": self.status,
            "join_date": self.join_date.isoformat() if self.join_date else None,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class LabourAttendance(Base, TimestampMixin):
    """
    Daily attendance record for a registered worker.
    Status can be PRESENT (1.0x), HALF_DAY (0.5x), or ABSENT (0.0x).
    """
    __tablename__ = "labour_attendance"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    worker_id = Column(UUID(as_uuid=True), ForeignKey("labour_workers.id", ondelete="CASCADE"), nullable=False, index=True)
    attendance_date = Column(Date, default=date.today, nullable=False, index=True)
    status = Column(String(20), nullable=False, default="PRESENT", index=True)  # PRESENT, HALF_DAY, ABSENT
    multiplier = Column(Float, default=1.0, nullable=False)  # 1.0, 0.5, 0.0
    daily_wage_rate = Column(Float, nullable=False)  # Snapshot of base wage
    calculated_wage = Column(Float, nullable=False, default=0.0)  # base * multiplier + overtime - deductions
    overtime_hours = Column(Float, default=0.0)
    overtime_amount = Column(Float, default=0.0)
    deduction_amount = Column(Float, default=0.0)
    activity = Column(String(150), nullable=True)  # e.g. Weeding, Sowing
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "worker_id": str(self.worker_id),
            "attendance_date": self.attendance_date.isoformat() if self.attendance_date else None,
            "status": self.status,
            "multiplier": float(self.multiplier),
            "daily_wage_rate": float(self.daily_wage_rate),
            "calculated_wage": float(self.calculated_wage),
            "overtime_hours": float(self.overtime_hours or 0.0),
            "overtime_amount": float(self.overtime_amount or 0.0),
            "deduction_amount": float(self.deduction_amount or 0.0),
            "activity": self.activity,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class LabourTask(Base, TimestampMixin):
    """
    Farm activity assignment assigned to one or more workers.
    Track task status: PENDING, IN_PROGRESS, COMPLETED.
    """
    __tablename__ = "labour_tasks"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    activity_name = Column(String(150), nullable=False, index=True)  # e.g. Weeding, Sowing, Harvesting, Spraying
    field_plot = Column(String(100), nullable=False)  # e.g. North Plot (3.0 ac)
    crop_name = Column(String(100), nullable=False)  # e.g. Maize, Soybean
    task_date = Column(Date, default=date.today, nullable=False)
    due_date = Column(Date, nullable=True)
    assigned_worker_ids = Column(Text, nullable=False)  # Comma-separated or JSON list of UUID strings
    workers_count = Column(Integer, default=1, nullable=False)
    status = Column(String(30), default="PENDING", nullable=False, index=True)  # PENDING, IN_PROGRESS, COMPLETED
    priority = Column(String(20), default="MEDIUM", nullable=False)  # LOW, MEDIUM, HIGH, URGENT
    completion_date = Column(Date, nullable=True)
    supervisor = Column(String(100), default="Balram (Farm Owner)")
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "activity_name": self.activity_name,
            "field_plot": self.field_plot,
            "crop_name": self.crop_name,
            "task_date": self.task_date.isoformat() if self.task_date else None,
            "due_date": self.due_date.isoformat() if self.due_date else None,
            "assigned_worker_ids": [w.strip() for w in self.assigned_worker_ids.split(",") if w.strip()] if self.assigned_worker_ids else [],
            "workers_count": self.workers_count,
            "status": self.status,
            "priority": self.priority,
            "completion_date": self.completion_date.isoformat() if self.completion_date else None,
            "supervisor": self.supervisor,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class LabourPayment(Base, TimestampMixin):
    """
    Wage disbursement record made to a farm worker.
    """
    __tablename__ = "labour_payments"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    worker_id = Column(UUID(as_uuid=True), ForeignKey("labour_workers.id", ondelete="CASCADE"), nullable=False, index=True)
    payment_date = Column(Date, default=date.today, nullable=False, index=True)
    amount = Column(Float, nullable=False)
    payment_mode = Column(String(50), default="Cash", nullable=False)  # Cash, UPI, Bank Transfer
    reference_no = Column(String(100), nullable=True)
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "worker_id": str(self.worker_id),
            "payment_date": self.payment_date.isoformat() if self.payment_date else None,
            "amount": float(self.amount),
            "payment_mode": self.payment_mode,
            "reference_no": self.reference_no,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
