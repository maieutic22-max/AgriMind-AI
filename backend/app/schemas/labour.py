from typing import List, Optional
from datetime import date
from pydantic import BaseModel, Field


# --------------------------------------------------------------------------
# Worker Schemas
# --------------------------------------------------------------------------
class WorkerCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150, description="Worker full name")
    phone: str = Field(..., min_length=10, max_length=20, description="Contact phone number")
    gender: str = Field(default="Male", description="Male, Female, or Other")
    role: str = Field(default="General Field Labour", description="Skill role e.g. Weeder, Harvester, Sprayer Specialist")
    daily_wage_rate: float = Field(..., gt=0, description="Base daily wage rate in ₹ (e.g. 500.0)")
    emergency_contact: Optional[str] = Field(None, max_length=150)
    address_village: str = Field(..., min_length=2, max_length=150, description="Village or neighborhood")
    status: Optional[str] = Field(default="ACTIVE", description="ACTIVE or INACTIVE")
    join_date: Optional[str] = Field(None, description="ISO format YYYY-MM-DD")
    notes: Optional[str] = None


class WorkerUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    gender: Optional[str] = None
    role: Optional[str] = None
    daily_wage_rate: Optional[float] = Field(None, gt=0)
    emergency_contact: Optional[str] = None
    address_village: Optional[str] = None
    status: Optional[str] = None
    notes: Optional[str] = None


class WorkerResponse(BaseModel):
    id: str
    farm_id: Optional[str] = None
    name: str
    phone: str
    gender: str
    role: str
    daily_wage_rate: float
    emergency_contact: Optional[str] = None
    address_village: str
    status: str
    join_date: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None
    # Computed metrics
    total_earned: Optional[float] = 0.0
    total_paid: Optional[float] = 0.0
    pending_wages: Optional[float] = 0.0
    days_present: Optional[int] = 0
    days_half_day: Optional[int] = 0
    days_absent: Optional[int] = 0


# --------------------------------------------------------------------------
# Attendance Schemas
# --------------------------------------------------------------------------
class AttendanceCreate(BaseModel):
    worker_id: str = Field(..., description="UUID of registered worker")
    attendance_date: Optional[str] = Field(None, description="ISO format YYYY-MM-DD (defaults to today)")
    status: str = Field(..., description="PRESENT, HALF_DAY, or ABSENT")
    overtime_hours: Optional[float] = Field(0.0, ge=0)
    overtime_amount: Optional[float] = Field(0.0, ge=0)
    deduction_amount: Optional[float] = Field(0.0, ge=0)
    activity: Optional[str] = Field(None, description="Farm activity performed on this shift")
    notes: Optional[str] = None


class AttendanceBulkItem(BaseModel):
    worker_id: str
    status: str  # PRESENT, HALF_DAY, ABSENT
    overtime_hours: Optional[float] = 0.0
    overtime_amount: Optional[float] = 0.0
    deduction_amount: Optional[float] = 0.0
    activity: Optional[str] = None
    notes: Optional[str] = None


class AttendanceBulkCreate(BaseModel):
    attendance_date: str = Field(..., description="ISO format YYYY-MM-DD")
    records: List[AttendanceBulkItem] = Field(..., min_length=1)


class AttendanceResponse(BaseModel):
    id: str
    worker_id: str
    worker_name: Optional[str] = None
    worker_role: Optional[str] = None
    attendance_date: str
    status: str  # PRESENT, HALF_DAY, ABSENT
    multiplier: float
    daily_wage_rate: float
    calculated_wage: float
    overtime_hours: float
    overtime_amount: float
    deduction_amount: float
    activity: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Farm Task / Activity Assignment Schemas
# --------------------------------------------------------------------------
class TaskCreate(BaseModel):
    activity_name: str = Field(..., min_length=2, max_length=150, description="e.g. Sowing, Weeding, Harvesting")
    field_plot: str = Field(..., min_length=2, max_length=100, description="e.g. North Plot (3.0 ac)")
    crop_name: str = Field(..., min_length=2, max_length=100, description="e.g. Maize, Soybean, Tomato")
    task_date: Optional[str] = Field(None, description="ISO format YYYY-MM-DD")
    due_date: Optional[str] = None
    assigned_worker_ids: List[str] = Field(default_factory=list, description="List of worker UUIDs")
    priority: Optional[str] = Field("MEDIUM", description="LOW, MEDIUM, HIGH, URGENT")
    supervisor: Optional[str] = "Balram (Farm Owner)"
    notes: Optional[str] = None


class TaskUpdateStatus(BaseModel):
    status: str = Field(..., description="PENDING, IN_PROGRESS, COMPLETED")
    completion_date: Optional[str] = None
    notes: Optional[str] = None


class TaskResponse(BaseModel):
    id: str
    activity_name: str
    field_plot: str
    crop_name: str
    task_date: str
    due_date: Optional[str] = None
    assigned_worker_ids: List[str]
    assigned_worker_names: Optional[List[str]] = []
    workers_count: int
    status: str  # PENDING, IN_PROGRESS, COMPLETED
    priority: str
    completion_date: Optional[str] = None
    supervisor: str
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Payment Schemas
# --------------------------------------------------------------------------
class PaymentCreate(BaseModel):
    worker_id: str = Field(..., description="UUID of worker receiving payment")
    amount: float = Field(..., gt=0, description="Disbursed payment in ₹")
    payment_date: Optional[str] = Field(None, description="ISO format YYYY-MM-DD")
    payment_mode: str = Field(default="Cash", description="Cash, UPI, or Bank Transfer")
    reference_no: Optional[str] = Field(None, max_length=100)
    notes: Optional[str] = None


class PaymentResponse(BaseModel):
    id: str
    worker_id: str
    worker_name: Optional[str] = None
    payment_date: str
    amount: float
    payment_mode: str
    reference_no: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Dashboard & Reports Schemas
# --------------------------------------------------------------------------
class LabourDashboardSummary(BaseModel):
    total_workers: int
    active_workers: int
    present_today: int
    half_day_today: int
    absent_today: int
    attendance_rate_today: float
    today_wage_bill: float
    total_wages_earned: float
    total_wages_paid: float
    total_pending_wages: float
    active_tasks_count: int
    completed_tasks_count: int


class AttendanceReportItem(BaseModel):
    date: str
    total_present: int
    total_half_day: int
    total_absent: int
    total_wage: float


class AttendanceReportResponse(BaseModel):
    start_date: str
    end_date: str
    total_days: int
    total_man_days: float
    total_wage_bill: float
    daily_records: List[AttendanceReportItem]


class WorkerWageReportItem(BaseModel):
    worker_id: str
    worker_name: str
    role: str
    daily_wage_rate: float
    days_present: int
    days_half_day: int
    days_absent: int
    total_earned: float
    total_paid: float
    pending_balance: float


class WageReportResponse(BaseModel):
    report_generated_date: str
    total_workers_counted: int
    total_earned_all: float
    total_paid_all: float
    total_pending_all: float
    workers: List[WorkerWageReportItem]
