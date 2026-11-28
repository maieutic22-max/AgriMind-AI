"""
inventory.py
FastAPI Router for Centralized Smart Inventory Management (Deliverables D24 & Core Integration).
Provides complete CRUD, purchase/consumption workflows, transactions, calendar tasks,
digital twin assessment, and alert APIs.
"""

from typing import List, Optional
from fastapi import APIRouter, Depends, Header, Query, HTTPException, status

from app.schemas.inventory import (
    InventoryItemResponse,
    InventoryItemListResponse,
    InventoryTransactionResponse,
    TransactionListResponse,
    StockPurchaseRequest,
    StockConsumeRequest,
    StockAdjustRequest,
    FarmActivityTaskCreate,
    FarmActivityTaskComplete,
    FarmActivityTaskResponse,
    FarmActivityTaskListResponse,
    InventoryDashboardResponse,
    DigitalTwinInventoryAssessmentResponse,
)
from app.modules.inventory.inventory_service import inventory_service
from app.core.security import decode_access_token

router = APIRouter(prefix="/inventory", tags=["Smart Inventory Management"])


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


# ---------------------------------------------------------------------------
# 1. Dashboard & Status
# ---------------------------------------------------------------------------
@router.get(
    "/dashboard",
    response_model=InventoryDashboardResponse,
    summary="Retrieve Central Inventory Dashboard Summary"
)
def get_dashboard(
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """
    Returns high-level inventory metrics: total items, low stock count,
    expiring items, comparable unit totals, category distributions, valuation, and recent transactions.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    return inventory_service.get_dashboard_summary(effective_user_id)


# ---------------------------------------------------------------------------
# 2. Inventory Items
# ---------------------------------------------------------------------------
@router.get(
    "",
    response_model=InventoryItemListResponse,
    summary="List Inventory Items"
)
def list_inventory_items(
    category: Optional[str] = Query(None, description="Category filter (e.g. Fertilizers, Seeds)"),
    search: Optional[str] = Query(None, description="Search term for name or brand"),
    stock_status: Optional[str] = Query(None, description="'all', 'low_stock', 'out_of_stock', 'expiring'"),
    sort_by: str = Query("name", description="'name', 'quantity', or 'expiry'"),
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Lists inventory items matching filter criteria."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    items = inventory_service.list_items(
        user_id=effective_user_id,
        category=category,
        search=search,
        stock_status=stock_status,
        sort_by=sort_by
    )
    return InventoryItemListResponse(success=True, items=items, total=len(items))


@router.get(
    "/{item_id}",
    response_model=InventoryItemResponse,
    summary="Get Specific Inventory Item"
)
def get_inventory_item(
    item_id: str,
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Returns single inventory item details."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    item = inventory_service.get_item_by_id(effective_user_id, item_id)
    if not item:
        raise HTTPException(status_code=404, detail=f"Inventory item '{item_id}' not found.")
    return item


# ---------------------------------------------------------------------------
# 3. Operations: Purchase, Consume, Adjust
# ---------------------------------------------------------------------------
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
    Farmer records a purchase once.
    Automatically increments stock, logs PURCHASE transaction,
    and synchronizes single-entry expense with Finance module.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    item, _ = inventory_service.record_purchase(effective_user_id, payload)
    return item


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
    except ValueError as ve:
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
    Allows farmers to adjust inventory (damaged stock, losses, physical verification)
    with a mandatory reason.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        item, _ = inventory_service.adjust_stock(effective_user_id, payload)
        return item
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# ---------------------------------------------------------------------------
# 4. Transactions Ledger
# ---------------------------------------------------------------------------
@router.get(
    "/transactions/ledger",
    response_model=TransactionListResponse,
    summary="List Auditable Inventory Transactions"
)
def list_transactions(
    item_id: Optional[str] = Query(None),
    transaction_type: Optional[str] = Query(None),
    limit: int = Query(50, ge=1, le=200),
    user_id: Optional[str] = Query(None),
    current_user_id: Optional[str] = Depends(get_optional_user_id)
):
    """Retrieves full immutable audit trail for inventory."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    txs = inventory_service.get_transactions(
        user_id=effective_user_id,
        item_id=item_id,
        transaction_type=transaction_type,
        limit=limit
    )
    return TransactionListResponse(success=True, transactions=txs, total=len(txs))


# ---------------------------------------------------------------------------
# 5. Farm Calendar / Activity Tasks
# ---------------------------------------------------------------------------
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
    """
    Schedules an activity. Checks inventory availability.
    Does NOT deduct stock upon scheduling.
    """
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
    """
    Completes a task and deducts confirmed actual resource consumption.
    Prevents duplicate deductions if called repeatedly.
    """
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
    """Cancels a scheduled task and releases any held stock reservations."""
    effective_user_id = user_id or current_user_id or "default-farmer"
    try:
        return inventory_service.cancel_task(user_id=effective_user_id, task_id=task_id)
    except ValueError as ve:
        raise HTTPException(status_code=400, detail=str(ve))


# ---------------------------------------------------------------------------
# 6. Digital Twin Live Assessment
# ---------------------------------------------------------------------------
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
    upcoming 30-day planned consumption, projected remaining stock,
    and purchase recommendations for simulation engines.
    """
    effective_user_id = user_id or current_user_id or "default-farmer"
    return inventory_service.get_digital_twin_assessment(effective_user_id)
