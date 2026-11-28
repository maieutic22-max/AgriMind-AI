import pytest
from app.api.v1.routes.labour import (
    get_labour_dashboard,
    list_workers,
    create_worker,
    get_worker,
    update_worker,
    list_attendance,
    create_attendance,
    create_bulk_attendance,
    list_tasks,
    create_task,
    update_task_status,
    list_payments,
    create_payment,
    get_attendance_report,
    get_wage_report,
    W1_ID,
    W2_ID,
)
from app.schemas.labour import (
    WorkerCreate,
    WorkerUpdate,
    AttendanceCreate,
    AttendanceBulkCreate,
    AttendanceBulkItem,
    TaskCreate,
    TaskUpdateStatus,
    PaymentCreate,
)


def test_labour_dashboard_kpis():
    """Verify aggregated labour dashboard KPIs (total workers, attendance, wages, pending liabilities)."""
    summary = get_labour_dashboard(db=None)
    assert summary.total_workers >= 5
    assert summary.active_workers >= 5
    assert summary.present_today >= 1
    assert summary.attendance_rate_today >= 0
    assert summary.today_wage_bill > 0
    assert summary.total_wages_earned > 0
    assert summary.total_wages_paid > 0
    assert summary.total_pending_wages >= 0
    assert summary.active_tasks_count >= 1


def test_worker_registration_and_update():
    """Verify registering a new farm worker and updating worker details."""
    new_worker_payload = WorkerCreate(
        name="Bhagwan Patil",
        phone="9822606677",
        gender="Male",
        role="Sprayer & Irrigation Operator",
        daily_wage_rate=520.0,
        emergency_contact="Asha Patil (Wife) - 9822606678",
        address_village="Niphad Kasba, Nashik",
        status="ACTIVE",
        join_date="2026-03-01",
        notes="Skilled in drip line cleaning and battery sprayer operation."
    )
    created = create_worker(new_worker_payload, db=None)
    assert created.name == "Bhagwan Patil"
    assert created.daily_wage_rate == 520.0
    assert created.status == "ACTIVE"
    assert created.pending_wages == 0.0

    # Retrieve worker
    fetched = get_worker(created.id, db=None)
    assert fetched.name == "Bhagwan Patil"

    # Update wage rate
    update_payload = WorkerUpdate(daily_wage_rate=550.0, notes="Wage revision after training")
    updated = update_worker(created.id, update_payload, db=None)
    assert updated.daily_wage_rate == 550.0
    assert "Wage revision" in (updated.notes or "")


def test_attendance_wage_calculation():
    """Verify wage calculations: Present (1.0x), Half-day (0.5x), Absent (0.0x), plus overtime."""
    # 1. Full day attendance with overtime
    att1 = create_attendance(
        AttendanceCreate(
            worker_id=str(W1_ID),
            attendance_date="2026-11-25",
            status="PRESENT",
            overtime_hours=2.0,
            overtime_amount=100.0,
            deduction_amount=0.0,
            activity="Wheat Sowing",
            notes="Completed full day plus 2 hours overtime"
        ),
        db=None
    )
    # W1 base wage is 500.0 -> 500.0 * 1.0 + 100 = 600.0
    assert att1.status == "PRESENT"
    assert att1.multiplier == 1.0
    assert att1.calculated_wage == 600.0

    # 2. Half day attendance
    att2 = create_attendance(
        AttendanceCreate(
            worker_id=str(W2_ID),
            attendance_date="2026-11-25",
            status="HALF_DAY",
            overtime_hours=0.0,
            overtime_amount=0.0,
            deduction_amount=0.0,
            activity="Tomato Weeding",
            notes="Morning shift only"
        ),
        db=None
    )
    # W2 base wage is 450.0 -> 450.0 * 0.5 = 225.0
    assert att2.status == "HALF_DAY"
    assert att2.multiplier == 0.5
    assert att2.calculated_wage == 225.0

    # 3. Absent attendance
    att3 = create_attendance(
        AttendanceCreate(
            worker_id=str(W1_ID),
            attendance_date="2026-11-24",
            status="ABSENT",
            notes="Medical leave"
        ),
        db=None
    )
    assert att3.status == "ABSENT"
    assert att3.multiplier == 0.0
    assert att3.calculated_wage == 0.0


def test_bulk_attendance():
    """Verify recording bulk daily attendance for multiple workers."""
    bulk_payload = AttendanceBulkCreate(
        attendance_date="2026-11-23",
        records=[
            AttendanceBulkItem(worker_id=str(W1_ID), status="PRESENT", activity="Harvesting"),
            AttendanceBulkItem(worker_id=str(W2_ID), status="HALF_DAY", activity="Sorting"),
        ]
    )
    results = create_bulk_attendance(bulk_payload, db=None)
    assert len(results) == 2
    assert results[0].status == "PRESENT"
    assert results[1].status == "HALF_DAY"


def test_task_assignment_and_status_tracking():
    """Verify assigning workers to farm activities and tracking task lifecycle (PENDING -> IN_PROGRESS -> COMPLETED)."""
    task_payload = TaskCreate(
        activity_name="Organic Liquid Fertilizer Drenching",
        field_plot="South Plot (3.0 ac)",
        crop_name="Paddy",
        task_date="2026-11-26",
        due_date="2026-11-27",
        assigned_worker_ids=[str(W1_ID), str(W2_ID)],
        priority="HIGH",
        supervisor="Balram (Farm Owner)",
        notes="Apply Jeevamrutha through drip venturi system."
    )
    created_task = create_task(task_payload, db=None)
    assert created_task.activity_name == "Organic Liquid Fertilizer Drenching"
    assert created_task.workers_count == 2
    assert created_task.status == "PENDING"
    assert len(created_task.assigned_worker_names or []) == 2

    # Transition to IN_PROGRESS
    in_prog = update_task_status(created_task.id, TaskUpdateStatus(status="IN_PROGRESS"), db=None)
    assert in_prog.status == "IN_PROGRESS"

    # Transition to COMPLETED
    completed = update_task_status(created_task.id, TaskUpdateStatus(status="COMPLETED", notes="Drenching verified."), db=None)
    assert completed.status == "COMPLETED"
    assert completed.completion_date is not None


def test_record_payment_and_pending_wages():
    """Verify recording wage payments and calculating pending wage balance."""
    # List payments
    payments = list_payments(worker_id=str(W1_ID), db=None)
    assert len(payments) >= 1

    # Record new payment
    pay_payload = PaymentCreate(
        worker_id=str(W1_ID),
        amount=500.0,
        payment_date="2026-11-26",
        payment_mode="UPI",
        reference_no="UPI-TEST-992201",
        notes="Diwali festival advance"
    )
    new_payment = create_payment(pay_payload, db=None)
    assert new_payment.amount == 500.0
    assert new_payment.payment_mode == "UPI"

    # Verify worker's total_paid increased
    worker = get_worker(str(W1_ID), db=None)
    assert worker.total_paid >= 1500.0


def test_attendance_and_wage_reports():
    """Verify attendance period reports and worker wage liability breakdown reports."""
    # 1. Attendance report
    att_report = get_attendance_report(days=7, db=None)
    assert att_report.total_days == 7
    assert att_report.total_man_days > 0
    assert att_report.total_wage_bill > 0
    assert len(att_report.daily_records) == 7

    # 2. Wage liability report
    wage_report = get_wage_report(db=None)
    assert wage_report.total_workers_counted >= 5
    assert wage_report.total_earned_all > 0
    assert wage_report.total_paid_all > 0
    assert wage_report.total_pending_all >= 0
    assert len(wage_report.workers) >= 5
