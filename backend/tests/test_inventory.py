import pytest
from fastapi import HTTPException
from app.api.v1.routes.inventory import (
    get_inventory_dashboard,
    list_inventory_items,
    create_inventory_item,
    get_inventory_item,
    update_inventory_item,
    add_stock,
    use_stock,
    list_transactions,
    get_inventory_alerts,
    get_inventory_reports,
)
from app.schemas.inventory import (
    InventoryItemCreate,
    InventoryItemUpdate,
    StockAddRequest,
    StockUseRequest,
)


def test_inventory_dashboard_kpis():
    """Verify aggregated dashboard KPIs: total items, total valuation, alerts, and category summaries."""
    dash = get_inventory_dashboard(db=None)
    assert dash.total_items >= 8
    assert dash.total_valuation > 0
    assert dash.low_stock_alerts_count >= 1
    assert len(dash.categories_summary) >= 3
    assert len(dash.active_alerts) >= 1


def test_inventory_item_registration_and_code_generation():
    """Verify item registration, auto-generation of item code, and total valuation computation."""
    payload = InventoryItemCreate(
        name="Bio-NPK Liquid Consortia",
        category="FERTILIZERS",
        brand_manufacturer="IFFCO Nano Biotech",
        current_quantity=20.0,
        unit="liters",
        cost_per_unit=350.0,
        min_threshold=5.0,
        storage_location="Bio-Input Locker A1",
        batch_lot_number="LOT-BIO-2026-N",
        notes="Nitrogen and phosphorus solubilizing bacterial inoculant.",
    )
    res = create_inventory_item(payload=payload, db=None)
    assert res.id is not None
    assert res.item_code.startswith("INV-FT-")
    assert res.current_quantity == 20.0
    assert res.total_valuation == 7000.0  # 20 * 350
    assert not res.is_low_stock
    assert res.stock_status == "IN_STOCK"

    # Fetch item by ID
    single = get_inventory_item(item_id=res.id, db=None)
    assert single.name == "Bio-NPK Liquid Consortia"


def test_inventory_item_filters_and_search():
    """Verify filtering items by category, stock status, expiry status, and search."""
    # List all
    all_items = list_inventory_items(db=None)
    assert len(all_items) >= 8

    # Filter by category
    seeds = list_inventory_items(category="SEEDS", db=None)
    assert len(seeds) >= 2
    assert all(s.category == "SEEDS" for s in seeds)

    # Filter by stock status
    low_stocks = list_inventory_items(stock_status="LOW_STOCK", db=None)
    assert len(low_stocks) >= 1
    assert all(s.is_low_stock for s in low_stocks)

    # Search by keyword
    search_res = list_inventory_items(search="Pioneer", db=None)
    assert len(search_res) >= 1
    assert "Pioneer" in search_res[0].name


def test_add_stock_and_quantity_increment():
    """Verify restocking increases quantity and records transaction."""
    all_items = list_inventory_items(db=None)
    target = all_items[0]
    initial_qty = target.current_quantity

    add_req = StockAddRequest(
        quantity=10.0,
        handled_by="Balram Farmer",
        reference_no="RECEIPT-RESTOCK-01",
        notes="Received fresh shipment from local cooperative.",
    )
    updated = add_stock(item_id=target.id, payload=add_req, db=None)
    assert updated.current_quantity == initial_qty + 10.0

    # Verify transaction log
    tr_list = list_transactions(item_id=target.id, transaction_type="ADD_STOCK", db=None)
    assert len(tr_list) >= 1
    assert tr_list[0].quantity == 10.0


def test_use_stock_and_quantity_decrement():
    """Verify consuming stock decrements available balance and logs field usage transaction."""
    all_items = list_inventory_items(db=None)
    # Find item with plenty of stock
    target = next(i for i in all_items if i.current_quantity >= 15.0)
    initial_qty = target.current_quantity

    use_req = StockUseRequest(
        quantity=5.0,
        target_field_plot="North Plot - 3.0 ac",
        purpose_activity="Foliar top-dressing application",
        handled_by="Kailash Jadhav",
        notes="Applied according to soil recommendation card.",
    )
    updated = use_stock(item_id=target.id, payload=use_req, db=None)
    assert updated.current_quantity == initial_qty - 5.0

    # Verify transaction log
    tr_list = list_transactions(item_id=target.id, transaction_type="USE_STOCK", db=None)
    assert len(tr_list) >= 1
    assert tr_list[0].quantity == 5.0
    assert tr_list[0].target_field_plot == "North Plot - 3.0 ac"


def test_insufficient_stock_validation():
    """Verify system blocks stock usage exceeding available quantity with HTTP 400."""
    all_items = list_inventory_items(db=None)
    target = all_items[0]
    excess_qty = target.current_quantity + 5000.0

    use_req = StockUseRequest(
        quantity=excess_qty,
        target_field_plot="West Field",
        purpose_activity="Excessive application test",
        handled_by="Tester",
    )
    with pytest.raises(HTTPException) as exc_info:
        use_stock(item_id=target.id, payload=use_req, db=None)
    assert exc_info.value.status_code == 400
    assert "Insufficient stock" in exc_info.value.detail


def test_alerts_and_reports():
    """Verify inventory alert detection and aggregated reports."""
    alerts = get_inventory_alerts(db=None)
    assert len(alerts) >= 1
    types = [a.alert_type for a in alerts]
    assert "LOW_STOCK" in types or "EXPIRING_SOON" in types

    report = get_inventory_reports(db=None)
    assert report.total_items >= 8
    assert report.total_valuation > 0
    assert len(report.categories_breakdown) >= 3
    assert len(report.low_stock_items) >= 1
