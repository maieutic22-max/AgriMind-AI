import uuid
from datetime import datetime, date, timedelta
from typing import List, Optional
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.database.models.inventory import (
    InventoryItem as InventoryItemModel,
    InventoryTransaction as InventoryTransactionModel,
)
from app.schemas.inventory import (
    InventoryItemCreate,
    InventoryItemUpdate,
    InventoryItemResponse,
    StockAddRequest,
    StockUseRequest,
    InventoryTransactionResponse,
    CategorySummaryItem,
    InventoryAlertItem,
    InventoryDashboardSummary,
    InventoryReportResponse,
)

router = APIRouter(prefix="/inventory", tags=["Smart Agricultural Inventory (Member 3)"])

# --------------------------------------------------------------------------
# Authentic In-Memory Seed State (Ensures Instant Responsiveness & Robust Fallback)
# --------------------------------------------------------------------------
IT1_ID = uuid.UUID("88880000-1111-2222-3333-444455556661")
IT2_ID = uuid.UUID("88880000-1111-2222-3333-444455556662")
IT3_ID = uuid.UUID("88880000-1111-2222-3333-444455556663")
IT4_ID = uuid.UUID("88880000-1111-2222-3333-444455556664")
IT5_ID = uuid.UUID("88880000-1111-2222-3333-444455556665")
IT6_ID = uuid.UUID("88880000-1111-2222-3333-444455556666")
IT7_ID = uuid.UUID("88880000-1111-2222-3333-444455556667")
IT8_ID = uuid.UUID("88880000-1111-2222-3333-444455556668")

TR1_ID = uuid.UUID("99990000-1111-2222-3333-444455556661")
TR2_ID = uuid.UUID("99990000-1111-2222-3333-444455556662")
TR3_ID = uuid.UUID("99990000-1111-2222-3333-444455556663")
TR4_ID = uuid.UUID("99990000-1111-2222-3333-444455556664")

TODAY = date.today()
TWO_MONTHS_AGO = TODAY - timedelta(days=60)
ONE_MONTH_AGO = TODAY - timedelta(days=30)
TWO_WEEKS_AGO = TODAY - timedelta(days=14)
IN_TWO_WEEKS = TODAY + timedelta(days=14)
IN_SIX_MONTHS = TODAY + timedelta(days=180)
IN_ONE_YEAR = TODAY + timedelta(days=365)
PAST_EXPIRED = TODAY - timedelta(days=10)

_IN_MEMORY_ITEMS = [
    {
        "id": IT1_ID,
        "farm_id": None,
        "item_code": "INV-SD-001",
        "name": "Hybrid Maize Seeds - Pioneer 3396",
        "category": "SEEDS",
        "brand_manufacturer": "Corteva Agriscience",
        "current_quantity": 45.0,
        "unit": "kg",
        "cost_per_unit": 280.0,
        "min_threshold": 15.0,
        "purchase_date": ONE_MONTH_AGO,
        "expiry_date": IN_ONE_YEAR,
        "storage_location": "Seed Room - Shelf S1",
        "batch_lot_number": "BN-MZ-2026-X11",
        "notes": "Treated seeds with high germination percentage (> 92%).",
        "created_at": datetime(2026, 10, 20, 10, 0, 0),
    },
    {
        "id": IT2_ID,
        "farm_id": None,
        "item_code": "INV-SD-002",
        "name": "Tomato F1 Hybrid Seeds - Abhinav",
        "category": "SEEDS",
        "brand_manufacturer": "Seminis / Bayer",
        "current_quantity": 0.3,  # 300 grams (LOW STOCK!)
        "unit": "kg",
        "cost_per_unit": 3800.0,
        "min_threshold": 0.5,
        "purchase_date": TWO_MONTHS_AGO,
        "expiry_date": IN_SIX_MONTHS,
        "storage_location": "Seed Room - Cold Cabinet",
        "batch_lot_number": "BN-TM-9081",
        "notes": "High yield indeterminate hybrid. Need reorder before nursery sowing.",
        "created_at": datetime(2026, 9, 25, 11, 0, 0),
    },
    {
        "id": IT3_ID,
        "farm_id": None,
        "item_code": "INV-FT-001",
        "name": "IFFCO Neem Coated Urea (46% N)",
        "category": "FERTILIZERS",
        "brand_manufacturer": "IFFCO Cooperative",
        "current_quantity": 12.0,
        "unit": "bags",
        "cost_per_unit": 268.0,
        "min_threshold": 5.0,
        "purchase_date": ONE_MONTH_AGO,
        "expiry_date": IN_ONE_YEAR,
        "storage_location": "Dry Input Shed A - Pallet 1",
        "batch_lot_number": "LOT-UR-550",
        "notes": "50kg standard moisture-proof bags. Essential for vegetative growth.",
        "created_at": datetime(2026, 10, 25, 9, 30, 0),
    },
    {
        "id": IT4_ID,
        "farm_id": None,
        "item_code": "INV-FT-002",
        "name": "Muriate of Potash (MOP 0-0-60)",
        "category": "FERTILIZERS",
        "brand_manufacturer": "IPL (Indian Potash Ltd)",
        "current_quantity": 2.0,  # LOW STOCK!
        "unit": "bags",
        "cost_per_unit": 1700.0,
        "min_threshold": 4.0,
        "purchase_date": TWO_MONTHS_AGO,
        "expiry_date": IN_ONE_YEAR,
        "storage_location": "Dry Input Shed A - Pallet 2",
        "batch_lot_number": "LOT-MOP-221",
        "notes": "Crucial for grain filling and root development. Reorder requested.",
        "created_at": datetime(2026, 9, 20, 14, 0, 0),
    },
    {
        "id": IT5_ID,
        "farm_id": None,
        "item_code": "INV-PS-001",
        "name": "Chlorpyrifos 20% EC Insecticide",
        "category": "PESTICIDES",
        "brand_manufacturer": "Tata Rallis",
        "current_quantity": 4.0,
        "unit": "liters",
        "cost_per_unit": 520.0,
        "min_threshold": 2.0,
        "purchase_date": ONE_MONTH_AGO,
        "expiry_date": IN_SIX_MONTHS,
        "storage_location": "Chemical Safety Locker - Shelf C2",
        "batch_lot_number": "RALLIS-CP-88",
        "notes": "Broad-spectrum contact insecticide for stem borer and cutworms.",
        "created_at": datetime(2026, 10, 28, 12, 0, 0),
    },
    {
        "id": IT6_ID,
        "farm_id": None,
        "item_code": "INV-PS-002",
        "name": "Bio-Neem Organic Insect Repellent (10,000 PPM)",
        "category": "PESTICIDES",
        "brand_manufacturer": "Multiplex Agro",
        "current_quantity": 10.0,
        "unit": "liters",
        "cost_per_unit": 390.0,
        "min_threshold": 5.0,
        "purchase_date": TWO_WEEKS_AGO,
        "expiry_date": IN_ONE_YEAR,
        "storage_location": "Chemical Safety Locker - Shelf C1",
        "batch_lot_number": "MP-NEEM-104",
        "notes": "Certified organic botanical repellent for preventive sucking pest sprays.",
        "created_at": datetime(2026, 11, 12, 10, 15, 0),
    },
    {
        "id": IT7_ID,
        "farm_id": None,
        "item_code": "INV-PS-003",
        "name": "Mancozeb 75% WP Contact Fungicide",
        "category": "PESTICIDES",
        "brand_manufacturer": "UPL Saaf",
        "current_quantity": 1.5,  # EXPIRING SOON!
        "unit": "kg",
        "cost_per_unit": 680.0,
        "min_threshold": 2.0,
        "purchase_date": TWO_MONTHS_AGO,
        "expiry_date": IN_TWO_WEEKS,  # 14 days remaining!
        "storage_location": "Chemical Safety Locker - Shelf C3",
        "batch_lot_number": "UPL-MN-771",
        "notes": "Effective against early blight and leaf spots. Utilize on next spray round before expiry.",
        "created_at": datetime(2026, 9, 15, 15, 0, 0),
    },
    {
        "id": IT8_ID,
        "farm_id": None,
        "item_code": "INV-IR-001",
        "name": "Drip Irrigation Lateral Pipe 16mm",
        "category": "MACHINERY_SPARES",
        "brand_manufacturer": "Jain Irrigation Systems",
        "current_quantity": 350.0,
        "unit": "units",
        "cost_per_unit": 14.0,
        "min_threshold": 100.0,
        "purchase_date": TWO_MONTHS_AGO,
        "expiry_date": None,
        "storage_location": "Hardware Yard - Bay H1",
        "batch_lot_number": "JISL-DR-2026",
        "notes": "Inline dripper spacing 40cm. Used for row crop irrigation maintenance.",
        "created_at": datetime(2026, 9, 18, 16, 30, 0),
    },
]

_IN_MEMORY_TRANSACTIONS = [
    {
        "id": TR1_ID,
        "item_id": IT1_ID,
        "transaction_type": "ADD_STOCK",
        "quantity": 50.0,
        "unit": "kg",
        "cost_per_unit": 280.0,
        "total_cost": 14000.0,
        "transaction_date": ONE_MONTH_AGO,
        "reference_no": "BILL-AGRI-10992",
        "target_field_plot": None,
        "purpose_activity": "Initial seasonal seed procurement",
        "handled_by": "Balram Farmer",
        "notes": "Purchased from Nashik Krishi Seva Kendra",
        "created_at": datetime(2026, 10, 20, 10, 30, 0),
    },
    {
        "id": TR2_ID,
        "item_id": IT1_ID,
        "transaction_type": "USE_STOCK",
        "quantity": 5.0,
        "unit": "kg",
        "cost_per_unit": 280.0,
        "total_cost": 1400.0,
        "transaction_date": TWO_WEEKS_AGO,
        "reference_no": "APP-FL-01",
        "target_field_plot": "North Plot - Maize 3.0 ac",
        "purpose_activity": "Gap filling & line re-sowing",
        "handled_by": "Kailash Jadhav",
        "notes": "Re-sown along northern row ends after light rain.",
        "created_at": datetime(2026, 11, 10, 8, 0, 0),
    },
    {
        "id": TR3_ID,
        "item_id": IT3_ID,
        "transaction_type": "USE_STOCK",
        "quantity": 4.0,
        "unit": "bags",
        "cost_per_unit": 268.0,
        "total_cost": 1072.0,
        "transaction_date": TWO_WEEKS_AGO,
        "reference_no": "APP-FL-02",
        "target_field_plot": "North Plot - Maize 3.0 ac",
        "purpose_activity": "First top-dressing after weeding",
        "handled_by": "Kailash Jadhav",
        "notes": "Applied 200 kg along crop root zones prior to furrow irrigation.",
        "created_at": datetime(2026, 11, 12, 9, 30, 0),
    },
    {
        "id": TR4_ID,
        "item_id": IT6_ID,
        "transaction_type": "USE_STOCK",
        "quantity": 2.0,
        "unit": "liters",
        "cost_per_unit": 390.0,
        "total_cost": 780.0,
        "transaction_date": TODAY,
        "reference_no": "APP-FL-03",
        "target_field_plot": "South Plot - Tomato 1.5 ac",
        "purpose_activity": "Preventive whitefly & thrips foliar spray",
        "handled_by": "Pandurang Shinde",
        "notes": "Mixed 5ml/L with knapsack battery sprayer.",
        "created_at": datetime(2026, 11, 27, 8, 45, 0),
    },
]


def _item_to_response(item: dict) -> InventoryItemResponse:
    qty = float(item["current_quantity"])
    cost = float(item["cost_per_unit"])
    min_t = float(item["min_threshold"])
    val = round(qty * cost, 2)

    # Low stock
    is_low = qty <= min_t
    if qty == 0:
        status_str = "OUT_OF_STOCK"
    elif is_low:
        status_str = "LOW_STOCK"
    else:
        status_str = "IN_STOCK"

    # Expiry
    exp_date = item.get("expiry_date")
    is_exp = False
    is_soon = False
    days_left = None

    if exp_date:
        if isinstance(exp_date, str):
            try:
                exp_date_obj = date.fromisoformat(exp_date)
            except ValueError:
                exp_date_obj = None
        else:
            exp_date_obj = exp_date

        if exp_date_obj:
            delta = (exp_date_obj - date.today()).days
            days_left = delta
            if delta < 0:
                is_exp = True
            elif delta <= 30:
                is_soon = True

    return InventoryItemResponse(
        id=str(item["id"]),
        farm_id=str(item["farm_id"]) if item.get("farm_id") else None,
        item_code=item["item_code"],
        name=item["name"],
        category=item["category"],
        brand_manufacturer=item.get("brand_manufacturer"),
        current_quantity=qty,
        unit=item["unit"],
        cost_per_unit=cost,
        total_valuation=val,
        min_threshold=min_t,
        purchase_date=item["purchase_date"].isoformat() if isinstance(item["purchase_date"], date) else str(item["purchase_date"]),
        expiry_date=exp_date.isoformat() if isinstance(exp_date, date) else (str(exp_date) if exp_date else None),
        storage_location=item.get("storage_location"),
        batch_lot_number=item.get("batch_lot_number"),
        notes=item.get("notes"),
        created_at=item["created_at"].isoformat() if isinstance(item.get("created_at"), datetime) else None,
        is_low_stock=is_low,
        stock_status=status_str,
        is_expired=is_exp,
        is_expiring_soon=is_soon,
        days_until_expiry=days_left,
    )


# --------------------------------------------------------------------------
# Dashboard KPI Endpoint
# --------------------------------------------------------------------------
@router.get("/dashboard", response_model=InventoryDashboardSummary)
def get_inventory_dashboard(db: Optional[Session] = Depends(get_db)):
    """
    Returns high-level inventory KPIs, total valuation, low-stock count, expiry alerts, and category summaries.
    """
    items_resp = [_item_to_response(i) for i in _IN_MEMORY_ITEMS]

    total_items = len(items_resp)
    total_val = sum(i.total_valuation for i in items_resp)
    in_stock_count = sum(1 for i in items_resp if i.stock_status == "IN_STOCK")
    low_stock_count = sum(1 for i in items_resp if i.is_low_stock)
    expiring_soon_count = sum(1 for i in items_resp if i.is_expiring_soon)
    expired_count = sum(1 for i in items_resp if i.is_expired)

    # Categories Breakdown
    cat_map: Dict[str, dict] = {}
    for i in items_resp:
        c = i.category
        if c not in cat_map:
            cat_map[c] = {
                "count": 0,
                "valuation": 0.0,
                "low_stock": 0,
                "expiring": 0,
            }
        cat_map[c]["count"] += 1
        cat_map[c]["valuation"] += i.total_valuation
        if i.is_low_stock:
            cat_map[c]["low_stock"] += 1
        if i.is_expired or i.is_expiring_soon:
            cat_map[c]["expiring"] += 1

    cats_summary = [
        CategorySummaryItem(
            category=cat,
            item_count=data["count"],
            total_valuation=round(data["valuation"], 2),
            low_stock_count=data["low_stock"],
            expiring_count=data["expiring"],
        )
        for cat, data in cat_map.items()
    ]

    # Active Alerts
    alerts = []
    for i in items_resp:
        if i.is_expired:
            alerts.append(
                InventoryAlertItem(
                    item_id=i.id,
                    item_code=i.item_code,
                    item_name=i.name,
                    category=i.category,
                    alert_type="EXPIRED",
                    message=f"Expired on {i.expiry_date}. Safe disposal recommended.",
                    severity="CRITICAL",
                    current_quantity=i.current_quantity,
                    unit=i.unit,
                )
            )
        elif i.is_expiring_soon:
            alerts.append(
                InventoryAlertItem(
                    item_id=i.id,
                    item_code=i.item_code,
                    item_name=i.name,
                    category=i.category,
                    alert_type="EXPIRING_SOON",
                    message=f"Expiring in {i.days_until_expiry} days ({i.expiry_date}). Utilize promptly.",
                    severity="WARNING",
                    current_quantity=i.current_quantity,
                    unit=i.unit,
                )
            )

        if i.is_low_stock:
            alerts.append(
                InventoryAlertItem(
                    item_id=i.id,
                    item_code=i.item_code,
                    item_name=i.name,
                    category=i.category,
                    alert_type="LOW_STOCK",
                    message=f"Current stock ({i.current_quantity} {i.unit}) is at or below threshold ({i.min_threshold} {i.unit}).",
                    severity="WARNING" if i.current_quantity > 0 else "CRITICAL",
                    current_quantity=i.current_quantity,
                    unit=i.unit,
                )
            )

    return InventoryDashboardSummary(
        total_items=total_items,
        total_valuation=round(total_val, 2),
        total_in_stock=in_stock_count,
        low_stock_alerts_count=low_stock_count,
        expiring_soon_count=expiring_soon_count,
        expired_count=expired_count,
        categories_summary=cats_summary,
        active_alerts=alerts,
    )


# --------------------------------------------------------------------------
# Inventory Item CRUD Endpoints
# --------------------------------------------------------------------------
@router.get("/items", response_model=List[InventoryItemResponse])
def list_inventory_items(
    category: Optional[str] = Query(None, description="Filter by category"),
    stock_status: Optional[str] = Query(None, description="Filter by IN_STOCK, LOW_STOCK, OUT_OF_STOCK"),
    expiry_status: Optional[str] = Query(None, description="Filter by OK, EXPIRING_SOON, EXPIRED"),
    search: Optional[str] = Query(None, description="Search item name, brand, code, location"),
    db: Optional[Session] = Depends(get_db),
):
    """
    List inventory items with search and category / stock / expiry filters.
    """
    cat_filter = category.upper().strip() if isinstance(category, str) and category.strip() and category.upper() != "ALL" else None
    st_filter = stock_status.upper().strip() if isinstance(stock_status, str) and stock_status.strip() and stock_status.upper() != "ALL" else None
    exp_filter = expiry_status.upper().strip() if isinstance(expiry_status, str) and expiry_status.strip() and expiry_status.upper() != "ALL" else None
    search_term = search.lower().strip() if isinstance(search, str) and search.strip() else None

    results = []
    for raw in _IN_MEMORY_ITEMS:
        item = _item_to_response(raw)

        if cat_filter and item.category.upper() != cat_filter:
            continue
        if st_filter and item.stock_status != st_filter:
            continue
        if exp_filter:
            if exp_filter == "EXPIRED" and not item.is_expired:
                continue
            if exp_filter == "EXPIRING_SOON" and not item.is_expiring_soon:
                continue
            if exp_filter == "OK" and (item.is_expired or item.is_expiring_soon):
                continue

        if search_term:
            match = (
                search_term in item.name.lower()
                or search_term in item.item_code.lower()
                or search_term in (item.brand_manufacturer or "").lower()
                or search_term in (item.storage_location or "").lower()
            )
            if not match:
                continue

        results.append(item)

    return results


@router.post("/items", response_model=InventoryItemResponse, status_code=status.HTTP_201_CREATED)
def create_inventory_item(payload: InventoryItemCreate, db: Optional[Session] = Depends(get_db)):
    """
    Add a new inventory material/supply item to farm stock.
    """
    code = payload.item_code
    if not code or not code.strip():
        prefix_map = {
            "SEEDS": "SD",
            "FERTILIZERS": "FT",
            "PESTICIDES": "PS",
            "MACHINERY_SPARES": "MS",
            "IRRIGATION_PACKAGING": "IR",
            "OTHER": "OT",
        }
        pre = prefix_map.get(payload.category.upper(), "IT")
        seq = len(_IN_MEMORY_ITEMS) + 1
        code = f"INV-{pre}-{seq:03d}"

    p_date = date.today()
    if payload.purchase_date:
        try:
            p_date = date.fromisoformat(payload.purchase_date)
        except ValueError:
            p_date = date.today()

    e_date = None
    if payload.expiry_date:
        try:
            e_date = date.fromisoformat(payload.expiry_date)
        except ValueError:
            e_date = None

    new_item = {
        "id": uuid.uuid4(),
        "farm_id": None,
        "item_code": code.strip(),
        "name": payload.name.strip(),
        "category": payload.category.upper().strip(),
        "brand_manufacturer": payload.brand_manufacturer.strip() if payload.brand_manufacturer else None,
        "current_quantity": float(payload.current_quantity),
        "unit": payload.unit or "kg",
        "cost_per_unit": float(payload.cost_per_unit),
        "min_threshold": float(payload.min_threshold),
        "purchase_date": p_date,
        "expiry_date": e_date,
        "storage_location": payload.storage_location.strip() if payload.storage_location else None,
        "batch_lot_number": payload.batch_lot_number.strip() if payload.batch_lot_number else None,
        "notes": payload.notes,
        "created_at": datetime.now(),
    }
    _IN_MEMORY_ITEMS.insert(0, new_item)

    # If initial stock > 0, automatically log initial ADD_STOCK transaction
    if new_item["current_quantity"] > 0:
        _IN_MEMORY_TRANSACTIONS.insert(0, {
            "id": uuid.uuid4(),
            "item_id": new_item["id"],
            "transaction_type": "ADD_STOCK",
            "quantity": new_item["current_quantity"],
            "unit": new_item["unit"],
            "cost_per_unit": new_item["cost_per_unit"],
            "total_cost": round(new_item["current_quantity"] * new_item["cost_per_unit"], 2),
            "transaction_date": p_date,
            "reference_no": "INITIAL-STOCK-ENTRY",
            "target_field_plot": None,
            "purpose_activity": "Initial opening stock registration",
            "handled_by": "Farm Inventory Manager",
            "notes": f"Opening inventory batch for {new_item['item_code']}",
            "created_at": datetime.now(),
        })

    return _item_to_response(new_item)


@router.get("/items/{item_id}", response_model=InventoryItemResponse)
def get_inventory_item(item_id: str, db: Optional[Session] = Depends(get_db)):
    """
    Get detailed profile of an inventory item.
    """
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid item UUID format.")

    match = next((i for i in _IN_MEMORY_ITEMS if i["id"] == i_uuid), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    return _item_to_response(match)


@router.put("/items/{item_id}", response_model=InventoryItemResponse)
def update_inventory_item(item_id: str, payload: InventoryItemUpdate, db: Optional[Session] = Depends(get_db)):
    """
    Update item specifications, cost, thresholds, location, or notes.
    """
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid item UUID format.")

    match = next((i for i in _IN_MEMORY_ITEMS if i["id"] == i_uuid), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    if payload.name is not None:
        match["name"] = payload.name.strip()
    if payload.category is not None:
        match["category"] = payload.category.upper().strip()
    if payload.brand_manufacturer is not None:
        match["brand_manufacturer"] = payload.brand_manufacturer.strip()
    if payload.unit is not None:
        match["unit"] = payload.unit.strip()
    if payload.cost_per_unit is not None:
        match["cost_per_unit"] = float(payload.cost_per_unit)
    if payload.min_threshold is not None:
        match["min_threshold"] = float(payload.min_threshold)
    if payload.storage_location is not None:
        match["storage_location"] = payload.storage_location.strip()
    if payload.batch_lot_number is not None:
        match["batch_lot_number"] = payload.batch_lot_number.strip()
    if payload.notes is not None:
        match["notes"] = payload.notes
    if payload.expiry_date is not None:
        try:
            match["expiry_date"] = date.fromisoformat(payload.expiry_date)
        except ValueError:
            pass

    return _item_to_response(match)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_inventory_item(item_id: str, db: Optional[Session] = Depends(get_db)):
    """
    Remove an inventory item from farm records.
    """
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid item UUID format.")

    idx = next((idx for idx, i in enumerate(_IN_MEMORY_ITEMS) if i["id"] == i_uuid), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    del _IN_MEMORY_ITEMS[idx]
    return None


# --------------------------------------------------------------------------
# Stock Operations: Add Stock & Use Stock
# --------------------------------------------------------------------------
@router.post("/items/{item_id}/add-stock", response_model=InventoryItemResponse)
def add_stock(item_id: str, payload: StockAddRequest, db: Optional[Session] = Depends(get_db)):
    """
    Restock inventory item: automatically increments quantity and records purchase transaction.
    """
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid item UUID format.")

    match = next((i for i in _IN_MEMORY_ITEMS if i["id"] == i_uuid), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    add_qty = float(payload.quantity)
    match["current_quantity"] = round(float(match["current_quantity"]) + add_qty, 2)

    cost_unit = float(payload.cost_per_unit) if payload.cost_per_unit is not None else float(match["cost_per_unit"])
    if payload.cost_per_unit is not None:
        match["cost_per_unit"] = cost_unit

    t_date = date.today()
    if payload.transaction_date:
        try:
            t_date = date.fromisoformat(payload.transaction_date)
        except ValueError:
            t_date = date.today()

    _IN_MEMORY_TRANSACTIONS.insert(0, {
        "id": uuid.uuid4(),
        "item_id": i_uuid,
        "transaction_type": "ADD_STOCK",
        "quantity": add_qty,
        "unit": match["unit"],
        "cost_per_unit": cost_unit,
        "total_cost": round(add_qty * cost_unit, 2),
        "transaction_date": t_date,
        "reference_no": payload.reference_no or "RESTOCK-PURCHASE",
        "target_field_plot": None,
        "purpose_activity": "Replenishment / Restock",
        "handled_by": payload.handled_by.strip(),
        "notes": payload.notes,
        "created_at": datetime.now(),
    })

    return _item_to_response(match)


@router.post("/items/{item_id}/use-stock", response_model=InventoryItemResponse)
def use_stock(item_id: str, payload: StockUseRequest, db: Optional[Session] = Depends(get_db)):
    """
    Consume or apply stock to field: validates available balance, automatically decrements quantity, and logs usage.
    """
    try:
        i_uuid = uuid.UUID(item_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid item UUID format.")

    match = next((i for i in _IN_MEMORY_ITEMS if i["id"] == i_uuid), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    curr_qty = float(match["current_quantity"])
    use_qty = float(payload.quantity)

    if use_qty > curr_qty:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient stock! Available: {curr_qty} {match['unit']}, Requested: {use_qty} {match['unit']}.",
        )

    match["current_quantity"] = round(curr_qty - use_qty, 2)
    cost_unit = float(match["cost_per_unit"])

    t_date = date.today()
    if payload.transaction_date:
        try:
            t_date = date.fromisoformat(payload.transaction_date)
        except ValueError:
            t_date = date.today()

    _IN_MEMORY_TRANSACTIONS.insert(0, {
        "id": uuid.uuid4(),
        "item_id": i_uuid,
        "transaction_type": "USE_STOCK",
        "quantity": use_qty,
        "unit": match["unit"],
        "cost_per_unit": cost_unit,
        "total_cost": round(use_qty * cost_unit, 2),
        "transaction_date": t_date,
        "reference_no": "FIELD-APPLICATION",
        "target_field_plot": payload.target_field_plot.strip() if payload.target_field_plot else "General Farm Use",
        "purpose_activity": payload.purpose_activity.strip() if payload.purpose_activity else "Field crop application",
        "handled_by": payload.handled_by.strip(),
        "notes": payload.notes,
        "created_at": datetime.now(),
    })

    return _item_to_response(match)


# --------------------------------------------------------------------------
# Transactions History Endpoints
# --------------------------------------------------------------------------
@router.get("/transactions", response_model=List[InventoryTransactionResponse])
def list_transactions(
    item_id: Optional[str] = Query(None, description="Filter by item ID"),
    transaction_type: Optional[str] = Query(None, description="Filter by ADD_STOCK or USE_STOCK"),
    category: Optional[str] = Query(None, description="Filter by item category"),
    db: Optional[Session] = Depends(get_db),
):
    """
    List purchase and usage history records with filters.
    """
    i_uuid = None
    if isinstance(item_id, str) and item_id.strip():
        try:
            i_uuid = uuid.UUID(item_id.strip())
        except ValueError:
            pass

    t_type = transaction_type.upper().strip() if isinstance(transaction_type, str) and transaction_type.strip() and transaction_type.upper() != "ALL" else None
    cat_filter = category.upper().strip() if isinstance(category, str) and category.strip() and category.upper() != "ALL" else None

    results = []
    for tr in _IN_MEMORY_TRANSACTIONS:
        if i_uuid and tr["item_id"] != i_uuid:
            continue
        if t_type and tr["transaction_type"] != t_type:
            continue

        item_match = next((i for i in _IN_MEMORY_ITEMS if i["id"] == tr["item_id"]), None)
        if cat_filter and item_match and item_match.get("category", "").upper() != cat_filter:
            continue

        results.append(
            InventoryTransactionResponse(
                id=str(tr["id"]),
                item_id=str(tr["item_id"]),
                item_name=item_match["name"] if item_match else "Material",
                item_code=item_match["item_code"] if item_match else None,
                category=item_match["category"] if item_match else None,
                transaction_type=tr["transaction_type"],
                quantity=float(tr["quantity"]),
                unit=tr["unit"],
                cost_per_unit=float(tr["cost_per_unit"]) if tr.get("cost_per_unit") is not None else None,
                total_cost=float(tr["total_cost"]) if tr.get("total_cost") is not None else None,
                transaction_date=tr["transaction_date"].isoformat() if isinstance(tr["transaction_date"], date) else str(tr["transaction_date"]),
                reference_no=tr.get("reference_no"),
                target_field_plot=tr.get("target_field_plot"),
                purpose_activity=tr.get("purpose_activity"),
                handled_by=tr["handled_by"],
                notes=tr.get("notes"),
                created_at=tr["created_at"].isoformat() if isinstance(tr.get("created_at"), datetime) else None,
            )
        )

    return results


# --------------------------------------------------------------------------
# Active Alerts & Inventory Reports Endpoints
# --------------------------------------------------------------------------
@router.get("/alerts", response_model=List[InventoryAlertItem])
def get_inventory_alerts(db: Optional[Session] = Depends(get_db)):
    """
    List all active low-stock warnings and expiring material reminders.
    """
    dash = get_inventory_dashboard(db=db)
    return dash.active_alerts


@router.get("/reports", response_model=InventoryReportResponse)
def get_inventory_reports(db: Optional[Session] = Depends(get_db)):
    """
    Generate comprehensive inventory valuation, low-stock audit, and reorder report.
    """
    items_resp = [_item_to_response(i) for i in _IN_MEMORY_ITEMS]
    dash = get_inventory_dashboard(db=db)

    low_stock = [i for i in items_resp if i.is_low_stock]
    expired = [i for i in items_resp if i.is_expired]
    expiring = [i for i in items_resp if i.is_expiring_soon]

    recent_usage_val = sum(
        float(tr.get("total_cost", 0.0))
        for tr in _IN_MEMORY_TRANSACTIONS
        if tr["transaction_type"] == "USE_STOCK"
    )

    return InventoryReportResponse(
        generated_at=datetime.now().isoformat(),
        total_items=len(items_resp),
        total_valuation=dash.total_valuation,
        categories_breakdown=dash.categories_summary,
        low_stock_items=low_stock,
        expired_items=expired,
        expiring_soon_items=expiring,
        total_consumed_value_recent=round(recent_usage_val, 2),
    )
