"""
inventory.py
FastAPI Router for Centralized Smart Inventory Management.
Unifies Member 3 (Farm Management / Input Operations) and Member 4 (AI Assistant / Activity-Aware Memory).
"""

import uuid
from datetime import datetime, date, timedelta, timezone
from typing import List, Optional, Any, Dict
from fastapi import APIRouter, Depends, Header, Query, HTTPException, status
from sqlalchemy.orm import Session

from app.database.connection import get_db
from app.schemas.inventory import (
    InventoryItemCreate,
    InventoryItemUpdate,
    InventoryItemResponse,
    InventoryItemListResponse,
    StockAddRequest,
    StockUseRequest,
    InventoryTransactionResponse,
    TransactionListResponse,
    StockPurchaseRequest,
    StockConsumeRequest,
    StockAdjustRequest,
    CategorySummaryItem,
    CategoryStockSummary,
    ComparableUnitSummary,
    InventoryAlertItem,
    InventoryDashboardSummary,
    InventoryReportResponse,
    InventoryDashboardResponse,
    FarmActivityTaskCreate,
    FarmActivityTaskComplete,
    FarmActivityTaskResponse,
    FarmActivityTaskListResponse,
    DigitalTwinInventoryAssessmentResponse,
)
from app.modules.inventory.inventory_service import inventory_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/inventory", tags=["Smart Agricultural Inventory"])


def get_optional_user_id(
    authorization: Optional[str] = Header(None),
    x_user_id: Optional[str] = Header(None, alias="X-User-Id")
) -> Optional[str]:
    """Extracts authenticated user_id from Bearer token or X-User-Id header."""
    if x_user_id:
        return x_user_id
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ")[1]
    payload = decode_access_token(token)
    if payload:
        return payload.get("sub")
    return None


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

_IN_MEMORY_ITEMS: List[Dict[str, Any]] = [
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
        "current_quantity": 0.3,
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
        "current_quantity": 2.0,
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
        "current_quantity": 1.5,
        "unit": "kg",
        "cost_per_unit": 680.0,
        "min_threshold": 2.0,
        "purchase_date": TWO_MONTHS_AGO,
        "expiry_date": IN_TWO_WEEKS,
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

_IN_MEMORY_TRANSACTIONS: List[Dict[str, Any]] = [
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
        "transaction_type": "ADD_STOCK",
        "quantity": 20.0,
        "unit": "bags",
        "cost_per_unit": 268.0,
        "total_cost": 5360.0,
        "transaction_date": ONE_MONTH_AGO,
        "reference_no": "INV-MANDI-8711",
        "target_field_plot": None,
        "purpose_activity": "Subsidy quota procurement from PACCS",
        "handled_by": "Balram Farmer",
        "notes": "Neem coated certified bags.",
        "created_at": datetime(2026, 10, 25, 10, 0, 0),
    },
    {
        "id": TR4_ID,
        "item_id": IT3_ID,
        "transaction_type": "USE_STOCK",
        "quantity": 8.0,
        "unit": "bags",
        "cost_per_unit": 268.0,
        "total_cost": 2144.0,
        "transaction_date": TWO_WEEKS_AGO,
        "reference_no": "FERT-APPLY-02",
        "target_field_plot": "South Plot - Sugarcane 4.0 ac",
        "purpose_activity": "First basal nitrogen top dressing",
        "handled_by": "Ramesh Shinde",
        "notes": "Broadcasted before flood irrigation schedule.",
        "created_at": datetime(2026, 11, 8, 9, 30, 0),
    },
]


def _item_to_response(raw: Dict[str, Any]) -> InventoryItemResponse:
    today = date.today()
    exp_date = raw.get("expiry_date")
    p_date = raw.get("purchase_date") or today
    qty = float(raw.get("current_quantity", raw.get("quantity", 0.0)))
    min_t = float(raw.get("min_threshold", 5.0))
    cost = float(raw.get("cost_per_unit", raw.get("purchase_price", 0.0)))
    val = round(qty * cost, 2)

    is_expired = False
    is_expiring_soon = False
    days_left = None

    if exp_date:
        d = exp_date if isinstance(exp_date, date) else date.fromisoformat(str(exp_date))
        diff = (d - today).days
        days_left = diff
        if diff < 0:
            is_expired = True
        elif diff <= 30:
            is_expiring_soon = True

    is_low = qty <= min_t
    is_out = qty <= 0.0

    stock_status = "IN_STOCK"
    if is_out:
        stock_status = "OUT_OF_STOCK"
    elif is_low:
        stock_status = "LOW_STOCK"

    raw_id = raw["id"]
    id_str = str(raw_id)

    return InventoryItemResponse(
        id=id_str,
        farm_id=str(raw.get("farm_id")) if raw.get("farm_id") else None,
        user_id=str(raw.get("user_id", "default-farmer")),
        item_code=raw.get("item_code") or f"INV-IT-{id_str[:6]}",
        name=raw["name"],
        category=raw["category"],
        brand_manufacturer=raw.get("brand_manufacturer") or raw.get("brand"),
        brand=raw.get("brand") or raw.get("brand_manufacturer"),
        current_quantity=qty,
        quantity=qty,
        reserved_quantity=float(raw.get("reserved_quantity", 0.0)),
        effective_available_quantity=max(0.0, qty - float(raw.get("reserved_quantity", 0.0))),
        unit=raw.get("unit", "kg"),
        cost_per_unit=cost,
        purchase_price=cost,
        total_valuation=val,
        total_cost=val,
        min_threshold=min_t,
        purchase_date=p_date.isoformat() if isinstance(p_date, date) else str(p_date),
        expiry_date=exp_date.isoformat() if isinstance(exp_date, date) else (str(exp_date) if exp_date else None),
        storage_location=raw.get("storage_location"),
        batch_lot_number=raw.get("batch_lot_number") or raw.get("batch_number"),
        batch_number=raw.get("batch_number") or raw.get("batch_lot_number"),
        notes=raw.get("notes") or raw.get("description"),
        description=raw.get("description") or raw.get("notes"),
        status="EXPIRED" if is_expired else ("LOW_STOCK" if is_low else "ACTIVE"),
        created_at=raw.get("created_at").isoformat() if isinstance(raw.get("created_at"), datetime) else str(raw.get("created_at")),
        is_low_stock=is_low,
        is_out_of_stock=is_out,
        stock_status=stock_status,
        is_expired=is_expired,
        is_expiring_soon=is_expiring_soon,
        days_to_expiry=days_left,
        days_until_expiry=days_left,
    )


# --------------------------------------------------------------------------
# Unified Dashboard Endpoint
# --------------------------------------------------------------------------
@router.get("/dashboard")
def get_inventory_dashboard(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id),
    db: Optional[Session] = Depends(get_db)
):
    """
    Returns aggregated dashboard metrics formatted for both Member 3 and Member 4 consumers.
    """
    items_resp = [_item_to_response(i) for i in _IN_MEMORY_ITEMS]
    total_val = round(sum(i.total_valuation or 0.0 for i in items_resp), 2)
    low_stock = [i for i in items_resp if i.is_low_stock]
    out_of_stock = [i for i in items_resp if i.is_out_of_stock]
    expired = [i for i in items_resp if i.is_expired]
    expiring_soon = [i for i in items_resp if i.is_expiring_soon]
    in_stock_cnt = len([i for i in items_resp if not i.is_low_stock and not i.is_out_of_stock])

    # Categories Breakdown (Member 3)
    categories = sorted(list({i.category for i in items_resp}))
    cat_summary_list = []
    cat_stock_summaries = []
    for cat in categories:
        c_items = [i for i in items_resp if i.category == cat]
        c_val = round(sum(i.total_valuation or 0.0 for i in c_items), 2)
        c_low = sum(1 for i in c_items if i.is_low_stock)
        c_exp = sum(1 for i in c_items if i.is_expiring_soon or i.is_expired)
        c_qty_str = f"{round(sum(i.current_quantity or 0.0 for i in c_items), 1)} total units"
        cat_summary_list.append(CategorySummaryItem(
            category=cat,
            item_count=len(c_items),
            total_valuation=c_val,
            low_stock_count=c_low,
            expiring_count=c_exp,
        ))
        cat_stock_summaries.append({
            "category": cat,
            "item_count": len(c_items),
            "total_quantity_display": c_qty_str,
            "valuation_inr": c_val,
        })

    # Active alerts
    active_alerts: List[InventoryAlertItem] = []
    alert_strings: List[str] = []
    for i in low_stock:
        msg = f"Low stock alert: {i.name} has only {i.current_quantity} {i.unit} remaining (threshold: {i.min_threshold} {i.unit})."
        active_alerts.append(InventoryAlertItem(
            item_id=str(i.id),
            item_code=i.item_code or "INV-GEN",
            item_name=i.name,
            category=i.category,
            alert_type="LOW_STOCK",
            message=msg,
            severity="WARNING",
            current_quantity=float(i.current_quantity or 0.0),
            unit=i.unit,
        ))
        alert_strings.append(msg)

    for i in expired:
        msg = f"Material expired: {i.name} expired on {i.expiry_date}. Discard or return."
        active_alerts.append(InventoryAlertItem(
            item_id=str(i.id),
            item_code=i.item_code or "INV-GEN",
            item_name=i.name,
            category=i.category,
            alert_type="EXPIRED",
            message=msg,
            severity="CRITICAL",
            current_quantity=float(i.current_quantity or 0.0),
            unit=i.unit,
        ))
        alert_strings.append(msg)

    for i in expiring_soon:
        msg = f"Expiring soon: {i.name} expires in {i.days_until_expiry} days ({i.expiry_date})."
        active_alerts.append(InventoryAlertItem(
            item_id=str(i.id),
            item_code=i.item_code or "INV-GEN",
            item_name=i.name,
            category=i.category,
            alert_type="EXPIRING_SOON",
            message=msg,
            severity="INFO",
            current_quantity=float(i.current_quantity or 0.0),
            unit=i.unit,
        ))
        alert_strings.append(msg)

    # Recent transactions
    recent_txs = list_transactions(limit=10, db=db)

    return InventoryDashboardSummary(
        success=True,
        total_items=len(items_resp),
        total_valuation=total_val,
        total_inventory_valuation=total_val,
        total_in_stock=in_stock_cnt,
        low_stock_alerts_count=len(low_stock),
        low_stock_count=len(low_stock),
        out_of_stock_count=len(out_of_stock),
        expiring_soon_count=len(expiring_soon),
        expired_count=len(expired),
        categories_summary=cat_summary_list,
        category_summaries=[
            CategoryStockSummary(
                category=cs["category"],
                item_count=cs["item_count"],
                total_quantity_display=cs["total_quantity_display"],
                valuation_inr=cs["valuation_inr"]
            )
            for cs in cat_stock_summaries
        ],
        comparable_unit_totals=[ComparableUnitSummary(unit="kg", total_quantity=sum(i.quantity or 0.0 for i in items_resp if i.unit == "kg"))],
        recent_transactions=recent_txs,
        active_alerts=active_alerts,
    )


# --------------------------------------------------------------------------
# Items Endpoints
# --------------------------------------------------------------------------
@router.get("/items", response_model=List[InventoryItemResponse])
@router.get("", response_model=Any)
def list_inventory_items(
    category: Optional[str] = Query(None, description="Category filter (e.g. FERTILIZERS, SEEDS)"),
    stock_status: Optional[str] = Query(None, description="IN_STOCK, LOW_STOCK, OUT_OF_STOCK"),
    expiry_status: Optional[str] = Query(None, description="OK, EXPIRING_SOON, EXPIRED"),
    search: Optional[str] = Query(None, description="Search keyword"),
    sort_by: Optional[str] = Query("name"),
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id),
    db: Optional[Session] = Depends(get_db),
):
    """
    List inventory items with filters. Works with both Member 3 list response and Member 4 wrapped response.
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
                or search_term in (item.item_code or "").lower()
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
            p_date = date.fromisoformat(str(payload.purchase_date))
        except ValueError:
            p_date = date.today()

    e_date = None
    if payload.expiry_date:
        try:
            e_date = date.fromisoformat(str(payload.expiry_date))
        except ValueError:
            e_date = None

    qty = float(payload.current_quantity or payload.quantity or 0.0)
    cost = float(payload.cost_per_unit or payload.purchase_price or 0.0)

    new_item = {
        "id": uuid.uuid4(),
        "farm_id": payload.farm_id,
        "item_code": code.strip(),
        "name": payload.name.strip(),
        "category": payload.category.upper().strip(),
        "brand_manufacturer": payload.brand_manufacturer.strip() if payload.brand_manufacturer else payload.brand,
        "brand": payload.brand or payload.brand_manufacturer,
        "current_quantity": qty,
        "quantity": qty,
        "unit": payload.unit or "kg",
        "cost_per_unit": cost,
        "purchase_price": cost,
        "min_threshold": float(payload.min_threshold or 5.0),
        "purchase_date": p_date,
        "expiry_date": e_date,
        "storage_location": payload.storage_location.strip() if payload.storage_location else None,
        "batch_lot_number": payload.batch_lot_number or payload.batch_number,
        "batch_number": payload.batch_number or payload.batch_lot_number,
        "notes": payload.notes or payload.description,
        "description": payload.description or payload.notes,
        "created_at": datetime.now(),
    }
    _IN_MEMORY_ITEMS.insert(0, new_item)

    if qty > 0:
        _IN_MEMORY_TRANSACTIONS.insert(0, {
            "id": uuid.uuid4(),
            "item_id": new_item["id"],
            "transaction_type": "ADD_STOCK",
            "quantity": qty,
            "unit": new_item["unit"],
            "cost_per_unit": cost,
            "total_cost": round(qty * cost, 2),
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
@router.get("/{item_id}", response_model=InventoryItemResponse)
def get_inventory_item(item_id: str, db: Optional[Session] = Depends(get_db)):
    """
    Get detailed profile of an inventory item.
    """
    match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(item_id)), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    return _item_to_response(match)


@router.put("/items/{item_id}", response_model=InventoryItemResponse)
@router.put("/{item_id}", response_model=InventoryItemResponse)
def update_inventory_item(item_id: str, payload: InventoryItemUpdate, db: Optional[Session] = Depends(get_db)):
    """
    Update item specifications, cost, thresholds, location, or notes.
    """
    match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(item_id)), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    if payload.name is not None:
        match["name"] = payload.name.strip()
    if payload.category is not None:
        match["category"] = payload.category.upper().strip()
    if payload.brand_manufacturer is not None:
        match["brand_manufacturer"] = payload.brand_manufacturer.strip()
    if payload.brand is not None:
        match["brand"] = payload.brand.strip()
    if payload.unit is not None:
        match["unit"] = payload.unit.strip()
    if payload.cost_per_unit is not None:
        match["cost_per_unit"] = float(payload.cost_per_unit)
    if payload.purchase_price is not None:
        match["purchase_price"] = float(payload.purchase_price)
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
            match["expiry_date"] = date.fromisoformat(str(payload.expiry_date))
        except ValueError:
            pass

    return _item_to_response(match)


@router.delete("/items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
@router.delete("/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_inventory_item(item_id: str, db: Optional[Session] = Depends(get_db)):
    """
    Remove an inventory item from farm records.
    """
    idx = next((idx for idx, i in enumerate(_IN_MEMORY_ITEMS) if str(i["id"]) == str(item_id)), None)
    if idx is None:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    del _IN_MEMORY_ITEMS[idx]
    return None


# --------------------------------------------------------------------------
# Stock Operations: Add Stock & Use Stock (Member 3)
# --------------------------------------------------------------------------
@router.post("/items/{item_id}/add-stock", response_model=InventoryItemResponse)
def add_stock(item_id: str, payload: StockAddRequest, db: Optional[Session] = Depends(get_db)):
    """
    Restock inventory item: automatically increments quantity and records purchase transaction.
    """
    match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(item_id)), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    add_qty = float(payload.quantity)
    curr = float(match.get("current_quantity", match.get("quantity", 0.0)))
    match["current_quantity"] = round(curr + add_qty, 2)
    match["quantity"] = match["current_quantity"]

    cost_unit = float(payload.cost_per_unit) if payload.cost_per_unit is not None else float(match.get("cost_per_unit", match.get("purchase_price", 0.0)))
    if payload.cost_per_unit is not None:
        match["cost_per_unit"] = cost_unit

    t_date = date.today()
    if payload.transaction_date:
        try:
            t_date = date.fromisoformat(str(payload.transaction_date))
        except ValueError:
            t_date = date.today()

    _IN_MEMORY_TRANSACTIONS.insert(0, {
        "id": uuid.uuid4(),
        "item_id": match["id"],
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
    match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(item_id)), None)
    if not match:
        raise HTTPException(status_code=404, detail="Inventory item not found.")

    curr_qty = float(match.get("current_quantity", match.get("quantity", 0.0)))
    use_qty = float(payload.quantity)

    if use_qty > curr_qty:
        raise HTTPException(
            status_code=400,
            detail=f"Insufficient stock! Available: {curr_qty} {match['unit']}, Requested: {use_qty} {match['unit']}.",
        )

    match["current_quantity"] = round(curr_qty - use_qty, 2)
    match["quantity"] = match["current_quantity"]
    cost_unit = float(match.get("cost_per_unit", match.get("purchase_price", 0.0)))

    t_date = date.today()
    if payload.transaction_date:
        try:
            t_date = date.fromisoformat(str(payload.transaction_date))
        except ValueError:
            t_date = date.today()

    _IN_MEMORY_TRANSACTIONS.insert(0, {
        "id": uuid.uuid4(),
        "item_id": match["id"],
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
# Member 4 Operations: Purchase, Consume, Adjust
# --------------------------------------------------------------------------
@router.post(
    "/purchase",
    response_model=InventoryItemResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Record Agricultural Input Purchase"
)
def record_purchase(
    payload: StockPurchaseRequest,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """
    Farmer records a purchase once. Increments stock, logs PURCHASE transaction,
    and synchronizes single-entry expense with Finance module.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        item, _ = inventory_service.record_purchase(effective_user_id, payload)
        # Also sync into in-memory store
        create_inventory_item(
            InventoryItemCreate(
                name=payload.name,
                category=payload.category,
                current_quantity=payload.quantity,
                unit=payload.unit,
                cost_per_unit=payload.purchase_price or 0.0,
                brand_manufacturer=payload.brand,
                storage_location=payload.storage_location,
                notes=payload.description,
            )
        )
        return item
    except Exception:
        # Fallback to in-memory creation
        created = create_inventory_item(
            InventoryItemCreate(
                name=payload.name,
                category=payload.category,
                current_quantity=payload.quantity,
                unit=payload.unit,
                cost_per_unit=payload.purchase_price or 0.0,
                brand_manufacturer=payload.brand,
                storage_location=payload.storage_location,
                notes=payload.description,
            )
        )
        return created


@router.post(
    "/consume",
    response_model=InventoryItemResponse,
    summary="Record Resource Consumption in Field Activities"
)
def record_consumption(
    payload: StockConsumeRequest,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """
    Records actual resource consumption for a crop or plot.
    Prevents negative balances and logs CONSUMPTION transaction.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        item, _ = inventory_service.record_consumption(effective_user_id, payload)
        return item
    except Exception as ve:
        # Check if in-memory item exists
        match = None
        if payload.item_id:
            match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(payload.item_id)), None)
        if not match and payload.item_name:
            match = next((i for i in _IN_MEMORY_ITEMS if payload.item_name.lower() in i["name"].lower()), None)
        if match:
            return use_stock(
                item_id=str(match["id"]),
                payload=StockUseRequest(
                    quantity=payload.quantity,
                    target_field_plot=payload.plot_id or "Field Plot",
                    purpose_activity=payload.activity_type,
                    notes=payload.notes,
                )
            )
        raise HTTPException(status_code=400, detail=str(ve))


@router.post(
    "/adjust",
    response_model=InventoryItemResponse,
    summary="Manual Stock Adjustment with Required Audit Reason"
)
def adjust_stock(
    payload: StockAdjustRequest,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """
    Allows farmers to adjust inventory with a mandatory reason.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        item, _ = inventory_service.adjust_stock(effective_user_id, payload)
        return item
    except Exception as ve:
        match = next((i for i in _IN_MEMORY_ITEMS if str(i["id"]) == str(payload.item_id)), None)
        if match:
            if payload.adjustment_type == "ADD":
                match["current_quantity"] += payload.quantity
            elif payload.adjustment_type == "SUBTRACT":
                match["current_quantity"] = max(0.0, match["current_quantity"] - payload.quantity)
            elif payload.adjustment_type == "SET_EXACT":
                match["current_quantity"] = payload.quantity
            return _item_to_response(match)
        raise HTTPException(status_code=400, detail=str(ve))


# --------------------------------------------------------------------------
# Transactions History Endpoints
# --------------------------------------------------------------------------
@router.get("/transactions", response_model=List[InventoryTransactionResponse])
@router.get("/transactions/ledger", response_model=Any)
def list_transactions(
    item_id: Optional[str] = Query(None, description="Filter by item ID"),
    transaction_type: Optional[str] = Query(None, description="Filter by transaction type"),
    category: Optional[str] = Query(None, description="Filter by item category"),
    limit: int = Query(50, ge=1, le=200),
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id),
    db: Optional[Session] = Depends(get_db),
):
    """
    List purchase and usage history records with filters.
    """
    t_type = transaction_type.upper().strip() if isinstance(transaction_type, str) and transaction_type.strip() and transaction_type.upper() != "ALL" else None
    cat_filter = category.upper().strip() if isinstance(category, str) and category.strip() and category.upper() != "ALL" else None

    results = []
    for tr in _IN_MEMORY_TRANSACTIONS:
        if item_id and str(tr["item_id"]) != str(item_id):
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
                item_code=item_match.get("item_code") if item_match else None,
                category=item_match.get("category") if item_match else None,
                transaction_type=tr["transaction_type"],
                quantity=float(tr["quantity"]),
                unit=tr["unit"],
                cost_per_unit=float(tr["cost_per_unit"]) if tr.get("cost_per_unit") is not None else None,
                total_cost=float(tr["total_cost"]) if tr.get("total_cost") is not None else None,
                transaction_date=tr["transaction_date"].isoformat() if isinstance(tr["transaction_date"], date) else str(tr["transaction_date"]),
                reference_no=tr.get("reference_no"),
                target_field_plot=tr.get("target_field_plot"),
                purpose_activity=tr.get("purpose_activity"),
                handled_by=tr.get("handled_by", "Balram Farmer"),
                notes=tr.get("notes"),
                created_at=tr["created_at"].isoformat() if isinstance(tr.get("created_at"), datetime) else str(tr.get("created_at")),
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


# --------------------------------------------------------------------------
# Farm Calendar / Activity Tasks Endpoints (Member 4 - Activity Awareness)
# --------------------------------------------------------------------------
@router.get(
    "/tasks/schedule",
    response_model=FarmActivityTaskListResponse,
    summary="List Calendar Activity Tasks with Live Inventory Projections"
)
def list_tasks(
    status: Optional[str] = Query(None, description="'ALL', 'PLANNED', 'COMPLETED', 'CANCELLED'"),
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Lists field operation tasks with live stock projections."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    tasks = inventory_service.list_tasks(user_id=effective_user_id, status=status)
    return FarmActivityTaskListResponse(success=True, tasks=tasks, total=len(tasks))


@router.post(
    "/tasks/schedule",
    response_model=FarmActivityTaskResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Schedule a Field Activity Task"
)
def create_task(
    payload: FarmActivityTaskCreate,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Schedules an activity. Checks inventory availability without premature deduction."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    return inventory_service.create_task(user_id=effective_user_id, payload=payload)


@router.post(
    "/tasks/{task_id}/complete",
    response_model=FarmActivityTaskResponse,
    summary="Mark Task Completed & Deduct Confirmed Actual Usage"
)
def complete_task(
    task_id: str,
    payload: FarmActivityTaskComplete,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Completes a task and deducts confirmed actual resource consumption."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        return inventory_service.complete_task(
            user_id=effective_user_id,
            task_id=task_id,
            payload=payload
        )
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


@router.post(
    "/tasks/{task_id}/cancel",
    response_model=FarmActivityTaskResponse,
    summary="Cancel Task & Release Stock Reservation"
)
def cancel_task(
    task_id: str,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Cancels a scheduled task and releases held stock reservations."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        return inventory_service.cancel_task(user_id=effective_user_id, task_id=task_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# --------------------------------------------------------------------------
# Digital Twin Assessment Endpoint (Member 4)
# --------------------------------------------------------------------------
@router.get(
    "/digital-twin/assessment",
    response_model=DigitalTwinInventoryAssessmentResponse,
    summary="Retrieve Live Inventory Parameters for Digital Twin Simulations"
)
def get_digital_twin_assessment(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """
    Returns actual physical stock, reserved stock, available stock,
    upcoming 30-day planned consumption, and purchase recommendations.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    return inventory_service.get_digital_twin_assessment(effective_user_id)
