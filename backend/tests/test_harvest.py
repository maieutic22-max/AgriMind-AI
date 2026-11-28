import pytest
from app.api.v1.routes.harvest import (
    get_harvest_dashboard,
    list_harvest_batches,
    create_harvest_batch,
    get_harvest_batch,
    update_harvest_batch,
    list_processings,
    create_processing,
    list_storages,
    create_storage_record,
    dispatch_from_storage,
    list_movements,
    create_movement,
    list_losses,
    record_loss,
    get_harvest_reports,
)
from app.schemas.harvest import (
    HarvestBatchCreate,
    HarvestBatchUpdate,
    ProcessingCreate,
    StorageCreate,
    StorageUpdateQuantity,
    MovementCreate,
    LossCreate,
)


def test_harvest_dashboard_kpis():
    """Verify aggregated dashboard KPI metrics: harvested, stored, lost, and grade distribution."""
    dash = get_harvest_dashboard(db=None)
    assert dash.total_harvested_quintals > 0
    assert dash.total_expected_quintals > 0
    assert dash.yield_achievement_pct > 0
    assert dash.total_stored_quintals >= 0
    assert dash.total_lost_quintals >= 0
    assert 0 <= dash.overall_loss_percentage <= 100
    assert "Grade A" in dash.grade_distribution
    assert len(dash.crop_harvest_summary) > 0


def test_harvest_batch_registration_and_variance():
    """Verify batch registration, auto-generation of lot code, and yield variance computation."""
    payload = HarvestBatchCreate(
        crop_name="Wheat",
        crop_variety="Shriram 111",
        field_plot="West Field - 2.0 ac",
        expected_quantity=40.0,
        actual_quantity=43.5,
        unit="Quintals",
        quality_rating="Excellent",
        grade="Grade A",
        moisture_content=11.8,
        status="HARVESTED",
        notes="High test weight grain, minimal lodging.",
    )
    res = create_harvest_batch(payload=payload, db=None)
    assert res.id is not None
    assert res.lot_code.startswith("LOT-WH-")
    assert res.actual_quantity == 43.5
    assert res.yield_variance == 3.5  # 43.5 - 40.0
    assert round(res.yield_efficiency_pct, 1) == 108.8  # (43.5 / 40.0) * 100

    # Fetch batch by ID
    single = get_harvest_batch(batch_id=res.id, db=None)
    assert single.crop_name == "Wheat"
    assert single.grade == "Grade A"


def test_harvest_batch_filtering_and_updates():
    """Verify batch list filters and updating batch status."""
    # List all
    all_b = list_harvest_batches(db=None)
    assert len(all_b) >= 4

    # Filter by crop
    maize_b = list_harvest_batches(crop_name="Maize", db=None)
    assert len(maize_b) >= 1
    assert all(b.crop_name == "Maize" for b in maize_b)

    # Filter by grade
    grade_a = list_harvest_batches(grade="Grade A", db=None)
    assert len(grade_a) >= 1
    assert all(b.grade == "Grade A" for b in grade_a)

    # Update batch status
    first_id = all_b[0].id
    updated = update_harvest_batch(
        batch_id=first_id,
        payload=HarvestBatchUpdate(notes="Updated post-harvest curing notes."),
        db=None,
    )
    assert "curing notes" in updated.notes


def test_processing_records_and_waste_tracking():
    """Verify processing operations (cleaning, sorting, packaging) and automatic waste logging."""
    all_b = list_harvest_batches(db=None)
    target_batch = all_b[0]

    proc_payload = ProcessingCreate(
        batch_id=target_batch.id,
        activity_type="PACKAGING",
        input_quantity=20.0,
        output_quantity=19.5,
        waste_quantity=0.5,
        packaging_type="Jute Bags 50kg",
        units_packed=39,
        operator_name="Packaging Supervisor Ramesh",
        notes="Graded grain packed into branded bags.",
    )
    proc_res = create_processing(payload=proc_payload, db=None)
    assert proc_res.id is not None
    assert proc_res.activity_type == "PACKAGING"
    assert proc_res.units_packed == 39

    # Verify listing
    p_list = list_processings(batch_id=target_batch.id, db=None)
    assert any(p.id == proc_res.id for p in p_list)


def test_storage_intake_and_dispatch():
    """Verify crop intake into storage and dispatch operation with inventory decrement."""
    all_b = list_harvest_batches(db=None)
    target_batch = all_b[0]

    st_payload = StorageCreate(
        batch_id=target_batch.id,
        facility_name="Nashik Central Ag-Logistics Silo",
        facility_type="SILO",
        storage_location="Chamber 4",
        stored_quantity=35.0,
        temperature_c=19.0,
        humidity_pct=55.0,
        notes="Safe moisture equilibrium achieved.",
    )
    st_res = create_storage_record(payload=st_payload, db=None)
    assert st_res.id is not None
    assert st_res.current_quantity == 35.0
    assert st_res.status == "STORED"

    # Dispatch partial quantity
    disp_res = dispatch_from_storage(
        storage_id=st_res.id,
        payload=StorageUpdateQuantity(dispatched_quantity=15.0, notes="Sold to milling cooperative."),
        db=None,
    )
    assert disp_res.current_quantity == 20.0
    assert disp_res.status == "PARTIALLY_DISPATCHED"


def test_crop_movement_history():
    """Verify logging and retrieving crop movement lifecycle records."""
    all_b = list_harvest_batches(db=None)
    target_batch = all_b[0]

    mv_payload = MovementCreate(
        batch_id=target_batch.id,
        movement_type="TRANSFER",
        source_location="Silo Chamber 4",
        destination_location="APMC Mandi Auction Platform 2",
        quantity=15.0,
        vehicle_transport_id="Truck MH-15-XX-1122",
        transporter_contact="Anand Logistics (9822001199)",
        notes="Transit to morning auction.",
    )
    mv_res = create_movement(payload=mv_payload, db=None)
    assert mv_res.id is not None
    assert mv_res.source_location == "Silo Chamber 4"

    mv_list = list_movements(batch_id=target_batch.id, db=None)
    assert len(mv_list) >= 1


def test_post_harvest_loss_audit_and_reports():
    """Verify recording post-harvest losses and generating aggregated audit report."""
    all_b = list_harvest_batches(db=None)
    target_batch = all_b[0]

    loss_payload = LossCreate(
        batch_id=target_batch.id,
        loss_stage="STORAGE",
        loss_quantity=0.6,
        unit="Quintals",
        loss_reason="Natural moisture shrinkage during warm storage week",
        preventive_measure="Keep cooling fans running during noon hours.",
    )
    loss_res = record_loss(payload=loss_payload, db=None)
    assert loss_res.id is not None
    assert loss_res.loss_stage == "STORAGE"

    # List losses
    losses = list_losses(batch_id=target_batch.id, db=None)
    assert len(losses) >= 1

    # Generate aggregated audit report
    report = get_harvest_reports(db=None)
    assert report.total_batches >= 4
    assert report.total_harvested_quintals > 0
    assert report.total_lost_quintals > 0
    assert "STORAGE" in report.loss_by_stage
    assert len(report.crop_breakdown) > 0
