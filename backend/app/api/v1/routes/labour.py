import uuid
from datetime import datetime, date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models.labour import (
    LabourWorker as LabourWorkerModel,
    LabourAttendance as LabourAttendanceModel,
    LabourTask as LabourTaskModel,
    LabourPayment as LabourPaymentModel,
)
from app.schemas.labour import (
    WorkerCreate,
    WorkerUpdate,
    WorkerResponse,
    AttendanceCreate,
    AttendanceBulkCreate,
    AttendanceResponse,
    TaskCreate,
    TaskUpdateStatus,
    TaskResponse,
    PaymentCreate,
    PaymentResponse,
    LabourDashboardSummary,
    AttendanceReportResponse,
    AttendanceReportItem,
    WageReportResponse,
    WorkerWageReportItem,
)

router = APIRouter(prefix="/labour", tags=["Farm Labour Management (Member 3)"])

# --------------------------------------------------------------------------
# Authentic In-Memory Seed State (Ensures Instant Responsiveness & Robust Fallback)
# --------------------------------------------------------------------------
W1_ID = uuid.UUID("11110000-1111-2222-3333-444455556661")
W2_ID = uuid.UUID("11110000-1111-2222-3333-444455556662")
W3_ID = uuid.UUID("11110000-1111-2222-3333-444455556663")
W4_ID = uuid.UUID("11110000-1111-2222-3333-444455556664")
W5_ID = uuid.UUID("11110000-1111-2222-3333-444455556665")

TASK1_ID = uuid.UUID("22220000-1111-2222-3333-444455556661")
TASK2_ID = uuid.UUID("22220000-1111-2222-3333-444455556662")
TASK3_ID = uuid.UUID("22220000-1111-2222-3333-444455556663")

TODAY = date.today()
YESTERDAY = TODAY - timedelta(days=1)
TWO_DAYS_AGO = TODAY - timedelta(days=2)
THREE_DAYS_AGO = TODAY - timedelta(days=3)

_IN_MEMORY_WORKERS = [
    {
        "id": W1_ID,
        "farm_id": None,
        "name": "Kailash Jadhav",
        "phone": "9822101122",
        "gender": "Male",
        "role": "General Field Labour & Sower",
        "daily_wage_rate": 500.0,
        "emergency_contact": "Sunita Jadhav (Wife) - 9822101123",
        "address_village": "Pimpalgaon Baswant, Nashik",
        "status": "ACTIVE",
        "join_date": date(2026, 1, 15),
        "notes": "Experienced in precision line sowing, bed formation, and weeding.",
        "created_at": datetime(2026, 1, 15, 9, 0, 0),
    },
    {
        "id": W2_ID,
        "farm_id": None,
        "name": "Sunita More",
        "phone": "9822202233",
        "gender": "Female",
        "role": "Weeding & Intercultural Specialist",
        "daily_wage_rate": 450.0,
        "emergency_contact": "Santosh More (Brother) - 9822202234",
        "address_village": "Ozar Kasba, Nashik",
        "status": "ACTIVE",
        "join_date": date(2026, 2, 1),
        "notes": "Skilled hand weeder, vegetable picker, and harvest grading.",
        "created_at": datetime(2026, 2, 1, 8, 30, 0),
    },
    {
        "id": W3_ID,
        "farm_id": None,
        "name": "Pandurang Shinde",
        "phone": "9822303344",
        "gender": "Male",
        "role": "Tractor & Machinery Operator",
        "daily_wage_rate": 650.0,
        "emergency_contact": "Ganesh Shinde (Son) - 9822303345",
        "address_village": "Dindori Rural, Nashik",
        "status": "ACTIVE",
        "join_date": date(2026, 1, 10),
        "notes": "Operates tractor, rotavator, seed drill, and power sprayer safely.",
        "created_at": datetime(2026, 1, 10, 10, 0, 0),
    },
    {
        "id": W4_ID,
        "farm_id": None,
        "name": "Rukmini Gaikwad",
        "phone": "9822404455",
        "gender": "Female",
        "role": "Harvesting & Sorting Specialist",
        "daily_wage_rate": 450.0,
        "emergency_contact": "Namdev Gaikwad (Husband) - 9822404456",
        "address_village": "Sinnar Ghat, Nashik",
        "status": "ACTIVE",
        "join_date": date(2026, 3, 5),
        "notes": "Fast picker for tomato, chilli, and maize cob harvesting.",
        "created_at": datetime(2026, 3, 5, 9, 15, 0),
    },
    {
        "id": W5_ID,
        "farm_id": None,
        "name": "Dnyaneshwar Pawar",
        "phone": "9822505566",
        "gender": "Male",
        "role": "Spraying & Irrigation Supervisor",
        "daily_wage_rate": 550.0,
        "emergency_contact": "Ashok Pawar (Brother) - 9822505567",
        "address_village": "Chandwad Basti, Nashik",
        "status": "ACTIVE",
        "join_date": date(2026, 2, 20),
        "notes": "Certified in knapsack sprayer operation, safety gear, and drip line maintenance.",
        "created_at": datetime(2026, 2, 20, 8, 45, 0),
    },
]

_IN_MEMORY_ATTENDANCE = [
    # Three Days Ago
    {
        "id": uuid.uuid4(),
        "worker_id": W1_ID,
        "attendance_date": THREE_DAYS_AGO,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 500.0,
        "calculated_wage": 500.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Maize Intercultural Weeding",
        "notes": "Full day shift completed",
        "created_at": datetime.now() - timedelta(days=3),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W2_ID,
        "attendance_date": THREE_DAYS_AGO,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 450.0,
        "calculated_wage": 450.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Maize Intercultural Weeding",
        "notes": "North plot weeding",
        "created_at": datetime.now() - timedelta(days=3),
    },
    # Two Days Ago
    {
        "id": uuid.uuid4(),
        "worker_id": W1_ID,
        "attendance_date": TWO_DAYS_AGO,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 500.0,
        "calculated_wage": 500.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Fertilizer Top-Dressing",
        "notes": "Urea application in Central plot",
        "created_at": datetime.now() - timedelta(days=2),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W3_ID,
        "attendance_date": TWO_DAYS_AGO,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 650.0,
        "calculated_wage": 750.0,
        "overtime_hours": 2.0,
        "overtime_amount": 100.0,
        "deduction_amount": 0.0,
        "activity": "Tractor Rotavator Tillage",
        "notes": "Completed extra tilling in South plot with 2 hrs overtime",
        "created_at": datetime.now() - timedelta(days=2),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W5_ID,
        "attendance_date": TWO_DAYS_AGO,
        "status": "HALF_DAY",
        "multiplier": 0.5,
        "daily_wage_rate": 550.0,
        "calculated_wage": 275.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Drip Filter Backwash",
        "notes": "Morning shift only",
        "created_at": datetime.now() - timedelta(days=2),
    },
    # Yesterday
    {
        "id": uuid.uuid4(),
        "worker_id": W1_ID,
        "attendance_date": YESTERDAY,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 500.0,
        "calculated_wage": 500.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Soybean Hand Weeding",
        "notes": "North Plot",
        "created_at": datetime.now() - timedelta(days=1),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W2_ID,
        "attendance_date": YESTERDAY,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 450.0,
        "calculated_wage": 450.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Soybean Hand Weeding",
        "notes": "North Plot",
        "created_at": datetime.now() - timedelta(days=1),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W4_ID,
        "attendance_date": YESTERDAY,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 450.0,
        "calculated_wage": 450.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Tomato Staking & Tying",
        "notes": "East Plot",
        "created_at": datetime.now() - timedelta(days=1),
    },
    # Today
    {
        "id": uuid.uuid4(),
        "worker_id": W1_ID,
        "attendance_date": TODAY,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 500.0,
        "calculated_wage": 500.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Weeding & Earthing Up",
        "notes": "Central Plot",
        "created_at": datetime.now(),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W2_ID,
        "attendance_date": TODAY,
        "status": "PRESENT",
        "multiplier": 1.0,
        "daily_wage_rate": 450.0,
        "calculated_wage": 450.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Weeding & Earthing Up",
        "notes": "Central Plot",
        "created_at": datetime.now(),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W5_ID,
        "attendance_date": TODAY,
        "status": "HALF_DAY",
        "multiplier": 0.5,
        "daily_wage_rate": 550.0,
        "calculated_wage": 275.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": "Foliar Micronutrient Spraying",
        "notes": "Completed morning spray shift",
        "created_at": datetime.now(),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W3_ID,
        "attendance_date": TODAY,
        "status": "ABSENT",
        "multiplier": 0.0,
        "daily_wage_rate": 650.0,
        "calculated_wage": 0.0,
        "overtime_hours": 0.0,
        "overtime_amount": 0.0,
        "deduction_amount": 0.0,
        "activity": None,
        "notes": "Informed leave for village fair",
        "created_at": datetime.now(),
    },
]

_IN_MEMORY_TASKS = [
    {
        "id": TASK1_ID,
        "activity_name": "Weeding & Intercultural Operations",
        "field_plot": "Central Plot (2.5 ac)",
        "crop_name": "Maize",
        "task_date": TODAY,
        "due_date": TODAY + timedelta(days=2),
        "assigned_worker_ids": [str(W1_ID), str(W2_ID)],
        "workers_count": 2,
        "status": "IN_PROGRESS",
        "priority": "HIGH",
        "completion_date": None,
        "supervisor": "Balram (Farm Owner)",
        "notes": "Clear broadleaf weeds and earth up hybrid maize rows before fertilizer top-dressing.",
        "created_at": datetime.now() - timedelta(days=1),
    },
    {
        "id": TASK2_ID,
        "activity_name": "Foliar Micronutrient & Neem Spraying",
        "field_plot": "North Plot (3.0 ac)",
        "crop_name": "Soybean",
        "task_date": TODAY,
        "due_date": TODAY + timedelta(days=1),
        "assigned_worker_ids": [str(W5_ID)],
        "workers_count": 1,
        "status": "IN_PROGRESS",
        "priority": "MEDIUM",
        "completion_date": None,
        "supervisor": "Balram (Farm Owner)",
        "notes": "Preventive organic neem oil (1500 ppm) + Boron micronutrient spray.",
        "created_at": datetime.now() - timedelta(days=1),
    },
    {
        "id": TASK3_ID,
        "activity_name": "Tractor Rotavator Pre-Sowing Tillage",
        "field_plot": "South Plot (3.0 ac)",
        "crop_name": "Wheat & Gram",
        "task_date": TWO_DAYS_AGO,
        "due_date": TWO_DAYS_AGO,
        "assigned_worker_ids": [str(W3_ID)],
        "workers_count": 1,
        "status": "COMPLETED",
        "priority": "HIGH",
        "completion_date": TWO_DAYS_AGO,
        "supervisor": "Balram (Farm Owner)",
        "notes": "Fine tilth prepared with 2 passes of 45HP tractor rotavator.",
        "created_at": datetime.now() - timedelta(days=3),
    },
]

_IN_MEMORY_PAYMENTS = [
    {
        "id": uuid.uuid4(),
        "worker_id": W1_ID,
        "payment_date": TWO_DAYS_AGO,
        "amount": 1000.0,
        "payment_mode": "UPI",
        "reference_no": "UPI-IND-882201991",
        "notes": "Weekly partial wage settlement",
        "created_at": datetime.now() - timedelta(days=2),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W2_ID,
        "payment_date": TWO_DAYS_AGO,
        "amount": 450.0,
        "payment_mode": "Cash",
        "reference_no": None,
        "notes": "Direct cash payment for earlier weeding shift",
        "created_at": datetime.now() - timedelta(days=2),
    },
    {
        "id": uuid.uuid4(),
        "worker_id": W3_ID,
        "payment_date": YESTERDAY,
        "amount": 750.0,
        "payment_mode": "Bank Transfer",
        "reference_no": "NEFT-SBI-4400192",
        "notes": "Tractor operation wage + overtime",
        "created_at": datetime.now() - timedelta(days=1),
    },
]


# --------------------------------------------------------------------------
# Helper Functions: Metric Computations
# --------------------------------------------------------------------------
def _get_worker_metrics(worker_id: uuid.UUID):
    # Total earned from all attendance
    worker_attendances = [a for a in _IN_MEMORY_ATTENDANCE if a["worker_id"] == worker_id]
    total_earned = sum(a["calculated_wage"] for a in worker_attendances)

    days_present = len([a for a in worker_attendances if a["status"] == "PRESENT"])
    days_half_day = len([a for a in worker_attendances if a["status"] == "HALF_DAY"])
    days_absent = len([a for a in worker_attendances if a["status"] == "ABSENT"])

    # Total paid
    worker_payments = [p for p in _IN_MEMORY_PAYMENTS if p["worker_id"] == worker_id]
    total_paid = sum(p["amount"] for p in worker_payments)

    pending_wages = max(0.0, round(total_earned - total_paid, 2))

    return {
        "total_earned": round(total_earned, 2),
        "total_paid": round(total_paid, 2),
        "pending_wages": pending_wages,
        "days_present": days_present,
        "days_half_day": days_half_day,
        "days_absent": days_absent,
    }


def _format_worker(w: dict) -> WorkerResponse:
    metrics = _get_worker_metrics(w["id"])
    return WorkerResponse(
        id=str(w["id"]),
        farm_id=str(w["farm_id"]) if w.get("farm_id") else None,
        name=w["name"],
        phone=w["phone"],
        gender=w["gender"],
        role=w["role"],
        daily_wage_rate=float(w["daily_wage_rate"]),
        emergency_contact=w.get("emergency_contact"),
        address_village=w["address_village"],
        status=w["status"],
        join_date=w["join_date"].isoformat() if isinstance(w.get("join_date"), (date, datetime)) else str(w.get("join_date") or ""),
        notes=w.get("notes"),
        created_at=w["created_at"].isoformat() if isinstance(w.get("created_at"), datetime) else str(w.get("created_at") or ""),
        total_earned=metrics["total_earned"],
        total_paid=metrics["total_paid"],
        pending_wages=metrics["pending_wages"],
        days_present=metrics["days_present"],
        days_half_day=metrics["days_half_day"],
        days_absent=metrics["days_absent"],
    )


def _format_attendance(a: dict) -> AttendanceResponse:
    worker = next((w for w in _IN_MEMORY_WORKERS if w["id"] == a["worker_id"]), None)
    return AttendanceResponse(
        id=str(a["id"]),
        worker_id=str(a["worker_id"]),
        worker_name=worker["name"] if worker else "Farm Worker",
        worker_role=worker["role"] if worker else "Labour",
        attendance_date=a["attendance_date"].isoformat() if isinstance(a.get("attendance_date"), (date, datetime)) else str(a.get("attendance_date") or ""),
        status=a["status"],
        multiplier=float(a["multiplier"]),
        daily_wage_rate=float(a["daily_wage_rate"]),
        calculated_wage=float(a["calculated_wage"]),
        overtime_hours=float(a.get("overtime_hours") or 0.0),
        overtime_amount=float(a.get("overtime_amount") or 0.0),
        deduction_amount=float(a.get("deduction_amount") or 0.0),
        activity=a.get("activity"),
        notes=a.get("notes"),
        created_at=a["created_at"].isoformat() if isinstance(a.get("created_at"), datetime) else str(a.get("created_at") or ""),
    )


def _format_task(t: dict) -> TaskResponse:
    worker_names = []
    worker_ids = t.get("assigned_worker_ids", [])
    for wid in worker_ids:
        w_uuid = uuid.UUID(wid) if isinstance(wid, str) else wid
        matched = next((w for w in _IN_MEMORY_WORKERS if w["id"] == w_uuid), None)
        if matched:
            worker_names.append(matched["name"])
        else:
            worker_names.append("Assigned Worker")

    return TaskResponse(
        id=str(t["id"]),
        activity_name=t["activity_name"],
        field_plot=t["field_plot"],
        crop_name=t["crop_name"],
        task_date=t["task_date"].isoformat() if isinstance(t.get("task_date"), (date, datetime)) else str(t.get("task_date") or ""),
        due_date=t["due_date"].isoformat() if isinstance(t.get("due_date"), (date, datetime)) else (str(t.get("due_date")) if t.get("due_date") else None),
        assigned_worker_ids=[str(wid) for wid in worker_ids],
        assigned_worker_names=worker_names,
        workers_count=int(t["workers_count"]),
        status=t["status"],
        priority=t["priority"],
        completion_date=t["completion_date"].isoformat() if isinstance(t.get("completion_date"), (date, datetime)) else (str(t.get("completion_date")) if t.get("completion_date") else None),
        supervisor=t.get("supervisor", "Balram (Farm Owner)"),
        notes=t.get("notes"),
        created_at=t["created_at"].isoformat() if isinstance(t.get("created_at"), datetime) else str(t.get("created_at") or ""),
    )


def _format_payment(p: dict) -> PaymentResponse:
    worker = next((w for w in _IN_MEMORY_WORKERS if w["id"] == p["worker_id"]), None)
    return PaymentResponse(
        id=str(p["id"]),
        worker_id=str(p["worker_id"]),
        worker_name=worker["name"] if worker else "Farm Worker",
        payment_date=p["payment_date"].isoformat() if isinstance(p.get("payment_date"), (date, datetime)) else str(p.get("payment_date") or ""),
        amount=float(p["amount"]),
        payment_mode=p["payment_mode"],
        reference_no=p.get("reference_no"),
        notes=p.get("notes"),
        created_at=p["created_at"].isoformat() if isinstance(p.get("created_at"), datetime) else str(p.get("created_at") or ""),
    )


# --------------------------------------------------------------------------
# Route 1: Dashboard KPI Summary
# --------------------------------------------------------------------------
@router.get("/dashboard", response_model=LabourDashboardSummary, summary="Get Farm Labour Dashboard KPI Summary")
def get_labour_dashboard(db: Optional[Session] = Depends(get_db)):
    # Total and Active workers
    total_workers = len(_IN_MEMORY_WORKERS)
    active_workers = len([w for w in _IN_MEMORY_WORKERS if w["status"] == "ACTIVE"])

    # Attendance today
    today_records = [a for a in _IN_MEMORY_ATTENDANCE if a["attendance_date"] == TODAY]
    present_today = len([a for a in today_records if a["status"] == "PRESENT"])
    half_day_today = len([a for a in today_records if a["status"] == "HALF_DAY"])
    absent_today = len([a for a in today_records if a["status"] == "ABSENT"])

    total_attendance_marked = present_today + half_day_today + absent_today
    attendance_rate = round(((present_today + (half_day_today * 0.5)) / active_workers * 100.0), 1) if active_workers > 0 else 0.0

    today_wage_bill = sum(a["calculated_wage"] for a in today_records)

    # All-time earnings, payments, and pending liability
    total_earned = sum(a["calculated_wage"] for a in _IN_MEMORY_ATTENDANCE)
    total_paid = sum(p["amount"] for p in _IN_MEMORY_PAYMENTS)
    total_pending = max(0.0, round(total_earned - total_paid, 2))

    # Tasks
    active_tasks = len([t for t in _IN_MEMORY_TASKS if t["status"] in ["PENDING", "IN_PROGRESS"]])
    completed_tasks = len([t for t in _IN_MEMORY_TASKS if t["status"] == "COMPLETED"])

    return LabourDashboardSummary(
        total_workers=total_workers,
        active_workers=active_workers,
        present_today=present_today,
        half_day_today=half_day_today,
        absent_today=absent_today,
        attendance_rate_today=attendance_rate,
        today_wage_bill=round(today_wage_bill, 2),
        total_wages_earned=round(total_earned, 2),
        total_wages_paid=round(total_paid, 2),
        total_pending_wages=total_pending,
        active_tasks_count=active_tasks,
        completed_tasks_count=completed_tasks,
    )


# --------------------------------------------------------------------------
# Route 2: Worker Registration & Management
# --------------------------------------------------------------------------
@router.get("/workers", response_model=List[WorkerResponse], summary="List all registered farm workers")
def list_workers(
    status: Optional[str] = Query(None, description="Filter by ACTIVE or INACTIVE"),
    role: Optional[str] = Query(None, description="Filter by role"),
    db: Optional[Session] = Depends(get_db)
):
    status_filter = status.upper().strip() if isinstance(status, str) and status.strip() else None
    role_filter = role.lower().strip() if isinstance(role, str) and role.strip() else None

    if db is not None:
        try:
            q = db.query(LabourWorkerModel)
            if status_filter:
                q = q.filter(LabourWorkerModel.status == status_filter)
            if role_filter:
                q = q.filter(LabourWorkerModel.role.ilike(f"%{role_filter}%"))
            db_workers = q.all()
            if db_workers:
                return [_format_worker(w.to_dict()) for w in db_workers]
        except Exception:
            pass

    workers = list(_IN_MEMORY_WORKERS)
    if status_filter:
        workers = [w for w in workers if w["status"] == status_filter]
    if role_filter:
        workers = [w for w in workers if role_filter in w["role"].lower()]

    return [_format_worker(w) for w in workers]


@router.post("/workers", response_model=WorkerResponse, status_code=status.HTTP_201_CREATED, summary="Register a new farm worker")
def create_worker(payload: WorkerCreate, db: Optional[Session] = Depends(get_db)):
    new_id = uuid.uuid4()
    now = datetime.now()

    join_dt = date.today()
    if payload.join_date:
        try:
            join_dt = date.fromisoformat(payload.join_date)
        except Exception:
            join_dt = date.today()

    new_worker = {
        "id": new_id,
        "farm_id": None,
        "name": payload.name.strip(),
        "phone": payload.phone.strip(),
        "gender": payload.gender,
        "role": payload.role.strip(),
        "daily_wage_rate": float(payload.daily_wage_rate),
        "emergency_contact": payload.emergency_contact,
        "address_village": payload.address_village.strip(),
        "status": payload.status.upper() if payload.status else "ACTIVE",
        "join_date": join_dt,
        "notes": payload.notes,
        "created_at": now,
    }

    if db is not None:
        try:
            db_w = LabourWorkerModel(
                id=new_id,
                name=new_worker["name"],
                phone=new_worker["phone"],
                gender=new_worker["gender"],
                role=new_worker["role"],
                daily_wage_rate=new_worker["daily_wage_rate"],
                emergency_contact=new_worker["emergency_contact"],
                address_village=new_worker["address_village"],
                status=new_worker["status"],
                join_date=join_dt,
                notes=new_worker["notes"],
            )
            db.add(db_w)
            db.commit()
            db.refresh(db_w)
        except Exception:
            pass

    _IN_MEMORY_WORKERS.append(new_worker)
    return _format_worker(new_worker)


@router.get("/workers/{worker_id}", response_model=WorkerResponse, summary="Get worker details by ID")
def get_worker(worker_id: str, db: Optional[Session] = Depends(get_db)):
    try:
        w_uuid = uuid.UUID(worker_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Worker UUID format")

    for w in _IN_MEMORY_WORKERS:
        if w["id"] == w_uuid:
            return _format_worker(w)

    if db is not None:
        try:
            db_w = db.query(LabourWorkerModel).filter(LabourWorkerModel.id == w_uuid).first()
            if db_w:
                return _format_worker(db_w.to_dict())
        except Exception:
            pass

    raise HTTPException(status_code=404, detail="Worker not found")


@router.put("/workers/{worker_id}", response_model=WorkerResponse, summary="Update worker details")
def update_worker(worker_id: str, payload: WorkerUpdate, db: Optional[Session] = Depends(get_db)):
    try:
        w_uuid = uuid.UUID(worker_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Worker UUID format")

    for w in _IN_MEMORY_WORKERS:
        if w["id"] == w_uuid:
            if payload.name is not None: w["name"] = payload.name.strip()
            if payload.phone is not None: w["phone"] = payload.phone.strip()
            if payload.gender is not None: w["gender"] = payload.gender
            if payload.role is not None: w["role"] = payload.role.strip()
            if payload.daily_wage_rate is not None: w["daily_wage_rate"] = float(payload.daily_wage_rate)
            if payload.emergency_contact is not None: w["emergency_contact"] = payload.emergency_contact
            if payload.address_village is not None: w["address_village"] = payload.address_village.strip()
            if payload.status is not None: w["status"] = payload.status.upper()
            if payload.notes is not None: w["notes"] = payload.notes
            return _format_worker(w)

    if db is not None:
        try:
            db_w = db.query(LabourWorkerModel).filter(LabourWorkerModel.id == w_uuid).first()
            if db_w:
                if payload.name is not None: db_w.name = payload.name.strip()
                if payload.phone is not None: db_w.phone = payload.phone.strip()
                if payload.gender is not None: db_w.gender = payload.gender
                if payload.role is not None: db_w.role = payload.role.strip()
                if payload.daily_wage_rate is not None: db_w.daily_wage_rate = float(payload.daily_wage_rate)
                if payload.emergency_contact is not None: db_w.emergency_contact = payload.emergency_contact
                if payload.address_village is not None: db_w.address_village = payload.address_village.strip()
                if payload.status is not None: db_w.status = payload.status.upper()
                if payload.notes is not None: db_w.notes = payload.notes
                db.commit()
                db.refresh(db_w)
                return _format_worker(db_w.to_dict())
        except Exception:
            pass

    raise HTTPException(status_code=404, detail="Worker not found")


# --------------------------------------------------------------------------
# Route 3: Daily Attendance & Wage Calculation
# --------------------------------------------------------------------------
@router.get("/attendance", response_model=List[AttendanceResponse], summary="List attendance records")
def list_attendance(
    attendance_date: Optional[str] = Query(None, description="Filter by YYYY-MM-DD"),
    worker_id: Optional[str] = Query(None, description="Filter by Worker UUID"),
    db: Optional[Session] = Depends(get_db)
):
    date_filter = None
    if isinstance(attendance_date, str) and attendance_date.strip():
        try:
            date_filter = date.fromisoformat(attendance_date.strip())
        except Exception:
            pass

    worker_filter = None
    if isinstance(worker_id, str) and worker_id.strip():
        try:
            worker_filter = uuid.UUID(worker_id.strip())
        except Exception:
            pass

    if db is not None:
        try:
            q = db.query(LabourAttendanceModel)
            if date_filter:
                q = q.filter(LabourAttendanceModel.attendance_date == date_filter)
            if worker_filter:
                q = q.filter(LabourAttendanceModel.worker_id == worker_filter)
            records = q.order_by(LabourAttendanceModel.attendance_date.desc()).all()
            if records:
                return [_format_attendance(a.to_dict()) for a in records]
        except Exception:
            pass

    records = list(_IN_MEMORY_ATTENDANCE)
    if date_filter:
        records = [a for a in records if a["attendance_date"] == date_filter]
    if worker_filter:
        records = [a for a in records if a["worker_id"] == worker_filter]

    records.sort(key=lambda x: str(x["attendance_date"]), reverse=True)
    return [_format_attendance(a) for a in records]


@router.post("/attendance", response_model=AttendanceResponse, status_code=status.HTTP_201_CREATED, summary="Record single daily attendance")
def create_attendance(payload: AttendanceCreate, db: Optional[Session] = Depends(get_db)):
    try:
        w_uuid = uuid.UUID(payload.worker_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Worker UUID format")

    worker = next((w for w in _IN_MEMORY_WORKERS if w["id"] == w_uuid), None)
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")

    att_date = date.today()
    if payload.attendance_date:
        try:
            att_date = date.fromisoformat(payload.attendance_date)
        except Exception:
            att_date = date.today()

    status_upper = payload.status.upper().strip()
    if status_upper not in ["PRESENT", "HALF_DAY", "ABSENT"]:
        raise HTTPException(status_code=400, detail="Status must be PRESENT, HALF_DAY, or ABSENT")

    multiplier = 1.0 if status_upper == "PRESENT" else (0.5 if status_upper == "HALF_DAY" else 0.0)
    base_wage = worker["daily_wage_rate"]
    overtime_amt = float(payload.overtime_amount or 0.0)
    deduction_amt = float(payload.deduction_amount or 0.0)
    calculated_wage = max(0.0, round((base_wage * multiplier) + overtime_amt - deduction_amt, 2))

    new_id = uuid.uuid4()
    now = datetime.now()

    # Check for existing attendance on same date for same worker; replace if exists
    existing = next((a for a in _IN_MEMORY_ATTENDANCE if a["worker_id"] == w_uuid and a["attendance_date"] == att_date), None)
    if existing:
        existing["status"] = status_upper
        existing["multiplier"] = multiplier
        existing["daily_wage_rate"] = base_wage
        existing["calculated_wage"] = calculated_wage
        existing["overtime_hours"] = float(payload.overtime_hours or 0.0)
        existing["overtime_amount"] = overtime_amt
        existing["deduction_amount"] = deduction_amt
        existing["activity"] = payload.activity
        existing["notes"] = payload.notes
        return _format_attendance(existing)

    new_record = {
        "id": new_id,
        "worker_id": w_uuid,
        "attendance_date": att_date,
        "status": status_upper,
        "multiplier": multiplier,
        "daily_wage_rate": base_wage,
        "calculated_wage": calculated_wage,
        "overtime_hours": float(payload.overtime_hours or 0.0),
        "overtime_amount": overtime_amt,
        "deduction_amount": deduction_amt,
        "activity": payload.activity,
        "notes": payload.notes,
        "created_at": now,
    }

    if db is not None:
        try:
            db_att = LabourAttendanceModel(
                id=new_id,
                worker_id=w_uuid,
                attendance_date=att_date,
                status=status_upper,
                multiplier=multiplier,
                daily_wage_rate=base_wage,
                calculated_wage=calculated_wage,
                overtime_hours=float(payload.overtime_hours or 0.0),
                overtime_amount=overtime_amt,
                deduction_amount=deduction_amt,
                activity=payload.activity,
                notes=payload.notes,
            )
            db.add(db_att)
            db.commit()
            db.refresh(db_att)
        except Exception:
            pass

    _IN_MEMORY_ATTENDANCE.append(new_record)
    return _format_attendance(new_record)


@router.post("/attendance/bulk", response_model=List[AttendanceResponse], summary="Record bulk attendance for multiple workers")
def create_bulk_attendance(payload: AttendanceBulkCreate, db: Optional[Session] = Depends(get_db)):
    try:
        att_date = date.fromisoformat(payload.attendance_date)
    except Exception:
        att_date = date.today()

    saved_records = []
    for item in payload.records:
        try:
            w_uuid = uuid.UUID(item.worker_id)
        except Exception:
            continue

        worker = next((w for w in _IN_MEMORY_WORKERS if w["id"] == w_uuid), None)
        if not worker:
            continue

        status_upper = item.status.upper().strip()
        if status_upper not in ["PRESENT", "HALF_DAY", "ABSENT"]:
            status_upper = "PRESENT"

        multiplier = 1.0 if status_upper == "PRESENT" else (0.5 if status_upper == "HALF_DAY" else 0.0)
        base_wage = worker["daily_wage_rate"]
        overtime_amt = float(item.overtime_amount or 0.0)
        deduction_amt = float(item.deduction_amount or 0.0)
        calculated_wage = max(0.0, round((base_wage * multiplier) + overtime_amt - deduction_amt, 2))

        existing = next((a for a in _IN_MEMORY_ATTENDANCE if a["worker_id"] == w_uuid and a["attendance_date"] == att_date), None)
        if existing:
            existing["status"] = status_upper
            existing["multiplier"] = multiplier
            existing["daily_wage_rate"] = base_wage
            existing["calculated_wage"] = calculated_wage
            existing["overtime_hours"] = float(item.overtime_hours or 0.0)
            existing["overtime_amount"] = overtime_amt
            existing["deduction_amount"] = deduction_amt
            existing["activity"] = item.activity
            existing["notes"] = item.notes
            saved_records.append(existing)
        else:
            new_id = uuid.uuid4()
            new_rec = {
                "id": new_id,
                "worker_id": w_uuid,
                "attendance_date": att_date,
                "status": status_upper,
                "multiplier": multiplier,
                "daily_wage_rate": base_wage,
                "calculated_wage": calculated_wage,
                "overtime_hours": float(item.overtime_hours or 0.0),
                "overtime_amount": overtime_amt,
                "deduction_amount": deduction_amt,
                "activity": item.activity,
                "notes": item.notes,
                "created_at": datetime.now(),
            }
            _IN_MEMORY_ATTENDANCE.append(new_rec)
            saved_records.append(new_rec)

    return [_format_attendance(a) for a in saved_records]


# --------------------------------------------------------------------------
# Route 4: Assign Workers to Farm Activities & Track Tasks
# --------------------------------------------------------------------------
@router.get("/tasks", response_model=List[TaskResponse], summary="List all farm activity tasks")
def list_tasks(
    status: Optional[str] = Query(None, description="Filter by PENDING, IN_PROGRESS, COMPLETED"),
    db: Optional[Session] = Depends(get_db)
):
    status_filter = status.upper().strip() if isinstance(status, str) and status.strip() else None

    if db is not None:
        try:
            q = db.query(LabourTaskModel)
            if status_filter:
                q = q.filter(LabourTaskModel.status == status_filter)
            tasks = q.order_by(LabourTaskModel.task_date.desc()).all()
            if tasks:
                return [_format_task(t.to_dict()) for t in tasks]
        except Exception:
            pass

    tasks = list(_IN_MEMORY_TASKS)
    if status_filter:
        tasks = [t for t in tasks if t["status"] == status_filter]

    tasks.sort(key=lambda x: str(x["task_date"]), reverse=True)
    return [_format_task(t) for t in tasks]


@router.post("/tasks", response_model=TaskResponse, status_code=status.HTTP_201_CREATED, summary="Assign workers to a new farm activity")
def create_task(payload: TaskCreate, db: Optional[Session] = Depends(get_db)):
    new_id = uuid.uuid4()
    now = datetime.now()

    task_dt = date.today()
    if payload.task_date:
        try:
            task_dt = date.fromisoformat(payload.task_date)
        except Exception:
            task_dt = date.today()

    due_dt = None
    if payload.due_date:
        try:
            due_dt = date.fromisoformat(payload.due_date)
        except Exception:
            due_dt = None

    assigned_ids = [w.strip() for w in payload.assigned_worker_ids if w.strip()]

    new_task = {
        "id": new_id,
        "activity_name": payload.activity_name.strip(),
        "field_plot": payload.field_plot.strip(),
        "crop_name": payload.crop_name.strip(),
        "task_date": task_dt,
        "due_date": due_dt,
        "assigned_worker_ids": assigned_ids,
        "workers_count": len(assigned_ids) if assigned_ids else 1,
        "status": "PENDING",
        "priority": payload.priority.upper() if payload.priority else "MEDIUM",
        "completion_date": None,
        "supervisor": payload.supervisor or "Balram (Farm Owner)",
        "notes": payload.notes,
        "created_at": now,
    }

    if db is not None:
        try:
            db_task = LabourTaskModel(
                id=new_id,
                activity_name=new_task["activity_name"],
                field_plot=new_task["field_plot"],
                crop_name=new_task["crop_name"],
                task_date=task_dt,
                due_date=due_dt,
                assigned_worker_ids=",".join(assigned_ids),
                workers_count=new_task["workers_count"],
                status="PENDING",
                priority=new_task["priority"],
                supervisor=new_task["supervisor"],
                notes=new_task["notes"],
            )
            db.add(db_task)
            db.commit()
            db.refresh(db_task)
        except Exception:
            pass

    _IN_MEMORY_TASKS.append(new_task)
    return _format_task(new_task)


@router.put("/tasks/{task_id}/status", response_model=TaskResponse, summary="Update task status")
def update_task_status(task_id: str, payload: TaskUpdateStatus, db: Optional[Session] = Depends(get_db)):
    try:
        t_uuid = uuid.UUID(task_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Task UUID format")

    target_status = payload.status.upper().strip()
    if target_status not in ["PENDING", "IN_PROGRESS", "COMPLETED"]:
        raise HTTPException(status_code=400, detail="Status must be PENDING, IN_PROGRESS, or COMPLETED")

    for t in _IN_MEMORY_TASKS:
        if t["id"] == t_uuid:
            t["status"] = target_status
            if target_status == "COMPLETED":
                t["completion_date"] = date.today()
            if payload.notes:
                t["notes"] = f"{t.get('notes', '')}\n[Update]: {payload.notes}".strip()
            return _format_task(t)

    if db is not None:
        try:
            db_t = db.query(LabourTaskModel).filter(LabourTaskModel.id == t_uuid).first()
            if db_t:
                db_t.status = target_status
                if target_status == "COMPLETED":
                    db_t.completion_date = date.today()
                if payload.notes:
                    db_t.notes = f"{db_t.notes or ''}\n[Update]: {payload.notes}".strip()
                db.commit()
                db.refresh(db_t)
                return _format_task(db_t.to_dict())
        except Exception:
            pass

    raise HTTPException(status_code=404, detail="Task not found")


# --------------------------------------------------------------------------
# Route 5: Record Payments & Pending Wages
# --------------------------------------------------------------------------
@router.get("/payments", response_model=List[PaymentResponse], summary="List all wage payments")
def list_payments(
    worker_id: Optional[str] = Query(None, description="Filter by Worker UUID"),
    db: Optional[Session] = Depends(get_db)
):
    worker_filter = None
    if isinstance(worker_id, str) and worker_id.strip():
        try:
            worker_filter = uuid.UUID(worker_id.strip())
        except Exception:
            pass

    if db is not None:
        try:
            q = db.query(LabourPaymentModel)
            if worker_filter:
                q = q.filter(LabourPaymentModel.worker_id == worker_filter)
            payments = q.order_by(LabourPaymentModel.payment_date.desc()).all()
            if payments:
                return [_format_payment(p.to_dict()) for p in payments]
        except Exception:
            pass

    payments = list(_IN_MEMORY_PAYMENTS)
    if worker_filter:
        payments = [p for p in payments if p["worker_id"] == worker_filter]

    payments.sort(key=lambda x: str(x["payment_date"]), reverse=True)
    return [_format_payment(p) for p in payments]


@router.post("/payments", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED, summary="Record a wage payment to a worker")
def create_payment(payload: PaymentCreate, db: Optional[Session] = Depends(get_db)):
    try:
        w_uuid = uuid.UUID(payload.worker_id)
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid Worker UUID format")

    worker = next((w for w in _IN_MEMORY_WORKERS if w["id"] == w_uuid), None)
    if not worker:
        raise HTTPException(status_code=404, detail="Worker not found")

    pay_date = date.today()
    if payload.payment_date:
        try:
            pay_date = date.fromisoformat(payload.payment_date)
        except Exception:
            pay_date = date.today()

    new_id = uuid.uuid4()
    now = datetime.now()

    new_payment = {
        "id": new_id,
        "worker_id": w_uuid,
        "payment_date": pay_date,
        "amount": float(payload.amount),
        "payment_mode": payload.payment_mode or "Cash",
        "reference_no": payload.reference_no,
        "notes": payload.notes,
        "created_at": now,
    }

    if db is not None:
        try:
            db_p = LabourPaymentModel(
                id=new_id,
                worker_id=w_uuid,
                payment_date=pay_date,
                amount=float(payload.amount),
                payment_mode=new_payment["payment_mode"],
                reference_no=payload.reference_no,
                notes=payload.notes,
            )
            db.add(db_p)
            db.commit()
            db.refresh(db_p)
        except Exception:
            pass

    _IN_MEMORY_PAYMENTS.append(new_payment)
    return _format_payment(new_payment)


# --------------------------------------------------------------------------
# Route 6: Worker History, Attendance Reports & Wage Reports
# --------------------------------------------------------------------------
@router.get("/reports/attendance", response_model=AttendanceReportResponse, summary="Attendance Report across Date Range")
def get_attendance_report(
    days: int = Query(7, ge=1, le=90, description="Report past N days"),
    db: Optional[Session] = Depends(get_db)
):
    end_date = date.today()
    start_date = end_date - timedelta(days=days - 1)

    daily_map = {}
    current = start_date
    while current <= end_date:
        daily_map[current] = {
            "present": 0,
            "half_day": 0,
            "absent": 0,
            "wage": 0.0,
        }
        current += timedelta(days=1)

    for a in _IN_MEMORY_ATTENDANCE:
        att_dt = a["attendance_date"]
        if start_date <= att_dt <= end_date and att_dt in daily_map:
            st = a["status"]
            if st == "PRESENT":
                daily_map[att_dt]["present"] += 1
            elif st == "HALF_DAY":
                daily_map[att_dt]["half_day"] += 1
            elif st == "ABSENT":
                daily_map[att_dt]["absent"] += 1
            daily_map[att_dt]["wage"] += a["calculated_wage"]

    daily_items = []
    total_man_days = 0.0
    total_wage_bill = 0.0

    for d in sorted(daily_map.keys()):
        item = daily_map[d]
        man_days = item["present"] + (item["half_day"] * 0.5)
        total_man_days += man_days
        total_wage_bill += item["wage"]
        daily_items.append(
            AttendanceReportItem(
                date=d.isoformat(),
                total_present=item["present"],
                total_half_day=item["half_day"],
                total_absent=item["absent"],
                total_wage=round(item["wage"], 2),
            )
        )

    return AttendanceReportResponse(
        start_date=start_date.isoformat(),
        end_date=end_date.isoformat(),
        total_days=days,
        total_man_days=round(total_man_days, 1),
        total_wage_bill=round(total_wage_bill, 2),
        daily_records=daily_items,
    )


@router.get("/reports/wages", response_model=WageReportResponse, summary="Comprehensive Worker Wage Liability Report")
def get_wage_report(db: Optional[Session] = Depends(get_db)):
    workers_report = []
    total_earned_all = 0.0
    total_paid_all = 0.0
    total_pending_all = 0.0

    for w in _IN_MEMORY_WORKERS:
        metrics = _get_worker_metrics(w["id"])
        total_earned_all += metrics["total_earned"]
        total_paid_all += metrics["total_paid"]
        total_pending_all += metrics["pending_wages"]

        workers_report.append(
            WorkerWageReportItem(
                worker_id=str(w["id"]),
                worker_name=w["name"],
                role=w["role"],
                daily_wage_rate=float(w["daily_wage_rate"]),
                days_present=metrics["days_present"],
                days_half_day=metrics["days_half_day"],
                days_absent=metrics["days_absent"],
                total_earned=metrics["total_earned"],
                total_paid=metrics["total_paid"],
                pending_balance=metrics["pending_wages"],
            )
        )

    # Sort workers with highest pending balance first
    workers_report.sort(key=lambda x: x.pending_balance, reverse=True)

    return WageReportResponse(
        report_generated_date=date.today().isoformat(),
        total_workers_counted=len(workers_report),
        total_earned_all=round(total_earned_all, 2),
        total_paid_all=round(total_paid_all, 2),
        total_pending_all=round(total_pending_all, 2),
        workers=workers_report,
    )
