"""
inventory_service.py
Centralized Smart Inventory Management Service (Deliverables D24 & Core Integration).
Serves as the single source of truth for all agricultural inputs and supplies across
Finance, Farm Calendar, Crop Management, Digital Twin, and AI Assistant.
"""

import uuid
import logging
from datetime import date, datetime, timedelta, timezone
from typing import List, Optional, Dict, Any, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import text

from app.database.connection import SessionLocal
from app.database.models.inventory import (
    InventoryItem,
    InventoryTransaction,
    FarmActivityTask,
    ActivityEvent,
)
from app.database.models.finance import Expense as ExpenseModel
from app.schemas.inventory import (
    InventoryItemResponse,
    InventoryTransactionResponse,
    StockPurchaseRequest,
    StockConsumeRequest,
    StockAdjustRequest,
    FarmActivityTaskCreate,
    FarmActivityTaskComplete,
    FarmActivityTaskResponse,
    InventoryDashboardResponse,
    CategoryStockSummary,
    ComparableUnitSummary,
    DigitalTwinInventoryAssessmentResponse,
)

logger = logging.getLogger("agrimind.inventory.service")


class InventoryService:
    def __init__(self):
        # In-memory fallback stores if database is not active
        self._in_memory_items: Dict[str, List[Dict[str, Any]]] = {}
        self._in_memory_transactions: Dict[str, List[Dict[str, Any]]] = {}
        self._in_memory_tasks: Dict[str, List[Dict[str, Any]]] = {}
        self._in_memory_events: Dict[str, List[Dict[str, Any]]] = {}
        self._seed_default_inventory_if_empty("default-farmer")

    # ------------------------------------------------------------------------
    # Internal Helpers
    # ------------------------------------------------------------------------
    def _format_item_response(self, item: Any) -> InventoryItemResponse:
        """Converts an ORM item or dict into a standard contract response."""
        today = date.today()
        if isinstance(item, InventoryItem):
            qty = float(item.quantity)
            res_qty = float(item.reserved_quantity or 0.0)
            avail = max(0.0, qty - res_qty)
            min_th = float(item.min_threshold or 0.0)
            exp_date = item.expiry_date

            days_to_exp = None
            is_exp_soon = False
            is_exp = False
            if exp_date:
                days_to_exp = (exp_date - today).days
                is_exp = days_to_exp < 0
                is_exp_soon = 0 <= days_to_exp <= 30

            return InventoryItemResponse(
                id=str(item.id),
                user_id=str(item.user_id),
                farm_id=str(item.farm_id) if item.farm_id else None,
                name=item.name,
                category=item.category,
                brand=item.brand,
                description=item.description,
                quantity=qty,
                reserved_quantity=res_qty,
                effective_available_quantity=avail,
                unit=item.unit,
                min_threshold=min_th,
                purchase_price=float(item.purchase_price or 0.0),
                total_cost=float(item.total_cost or 0.0),
                supplier=item.supplier,
                purchase_date=item.purchase_date,
                expiry_date=item.expiry_date,
                batch_number=item.batch_number,
                storage_location=item.storage_location,
                status="OUT_OF_STOCK" if qty <= 0 else ("LOW_STOCK" if qty <= min_th else "IN_STOCK"),
                is_low_stock=qty <= min_th and qty > 0,
                is_out_of_stock=qty <= 0,
                is_expiring_soon=is_exp_soon,
                is_expired=is_exp,
                days_to_expiry=days_to_exp,
                created_at=item.created_at,
                updated_at=item.updated_at,
            )
        else:
            qty = float(item.get("quantity", 0.0))
            res_qty = float(item.get("reserved_quantity", 0.0))
            avail = max(0.0, qty - res_qty)
            min_th = float(item.get("min_threshold", 5.0))
            exp_date = item.get("expiry_date")

            days_to_exp = None
            is_exp_soon = False
            is_exp = False
            if exp_date:
                if isinstance(exp_date, str):
                    exp_date = date.fromisoformat(exp_date)
                days_to_exp = (exp_date - today).days
                is_exp = days_to_exp < 0
                is_exp_soon = 0 <= days_to_exp <= 30

            return InventoryItemResponse(
                id=str(item["id"]),
                user_id=str(item["user_id"]),
                farm_id=item.get("farm_id"),
                name=item["name"],
                category=item["category"],
                brand=item.get("brand"),
                description=item.get("description"),
                quantity=qty,
                reserved_quantity=res_qty,
                effective_available_quantity=avail,
                unit=item.get("unit", "kg"),
                min_threshold=min_th,
                purchase_price=float(item.get("purchase_price", 0.0)),
                total_cost=float(item.get("total_cost", 0.0)),
                supplier=item.get("supplier"),
                purchase_date=item.get("purchase_date"),
                expiry_date=item.get("expiry_date"),
                batch_number=item.get("batch_number"),
                storage_location=item.get("storage_location"),
                status="OUT_OF_STOCK" if qty <= 0 else ("LOW_STOCK" if qty <= min_th else "IN_STOCK"),
                is_low_stock=qty <= min_th and qty > 0,
                is_out_of_stock=qty <= 0,
                is_expiring_soon=is_exp_soon,
                is_expired=is_exp,
                days_to_expiry=days_to_exp,
                created_at=item.get("created_at"),
                updated_at=item.get("updated_at"),
            )

    def _seed_default_inventory_if_empty(self, user_id: str):
        """Seeds realistic initial inventory for new farmers if no records exist."""
        if user_id in self._in_memory_items and len(self._in_memory_items[user_id]) > 0:
            return

        now = datetime.now(timezone.utc)
        defaults = [
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "name": "Urea Fertilizer",
                "category": "Fertilizers",
                "brand": "IFFCO Neem Coated",
                "quantity": 50.0,
                "reserved_quantity": 0.0,
                "unit": "kg",
                "min_threshold": 10.0,
                "purchase_price": 28.0,
                "total_cost": 1400.0,
                "supplier": "Kisan Seva Kendra, Mandya",
                "purchase_date": date.today() - timedelta(days=15),
                "expiry_date": date.today() + timedelta(days=365),
                "batch_number": "UF-2026-A4",
                "storage_location": "Main Farm Shed",
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "name": "DAP Fertilizer",
                "category": "Fertilizers",
                "brand": "Coromandel Gromor",
                "quantity": 25.0,
                "reserved_quantity": 0.0,
                "unit": "kg",
                "min_threshold": 10.0,
                "purchase_price": 54.0,
                "total_cost": 1350.0,
                "supplier": "Kisan Seva Kendra, Mandya",
                "purchase_date": date.today() - timedelta(days=20),
                "expiry_date": date.today() + timedelta(days=300),
                "batch_number": "DAP-891",
                "storage_location": "Main Farm Shed",
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "name": "Hybrid Maize Seeds",
                "category": "Seeds",
                "brand": "Pioneer P3396",
                "quantity": 8.0,
                "reserved_quantity": 0.0,
                "unit": "kg",
                "min_threshold": 10.0,
                "purchase_price": 350.0,
                "total_cost": 2800.0,
                "supplier": "National Seeds Corp",
                "purchase_date": date.today() - timedelta(days=40),
                "expiry_date": date.today() + timedelta(days=180),
                "batch_number": "MZ-774",
                "storage_location": "Seed Locker",
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "name": "Neem Oil Bio-Pesticide",
                "category": "Pesticides",
                "brand": "AgroNeem 10000 PPM",
                "quantity": 2.0,
                "reserved_quantity": 0.0,
                "unit": "liters",
                "min_threshold": 2.0,
                "purchase_price": 420.0,
                "total_cost": 840.0,
                "supplier": "BioCrop Solutions",
                "purchase_date": date.today() - timedelta(days=50),
                "expiry_date": date.today() + timedelta(days=20),  # Expiring soon
                "batch_number": "NM-009",
                "storage_location": "Chemical Cabinet",
                "created_at": now,
                "updated_at": now,
            },
        ]
        self._in_memory_items[user_id] = defaults

    # ------------------------------------------------------------------------
    # 1. Stock Addition / Purchase Operations
    # ------------------------------------------------------------------------
    def record_purchase(self, user_id: str, payload: StockPurchaseRequest) -> Tuple[InventoryItemResponse, str]:
        """
        Records an agricultural input purchase.
        - Identifies or creates the appropriate item.
        - Increases stock balance.
        - Records an immutable PURCHASE transaction.
        - Automatically synchronizes with Finance module as an Expense if requested.
        - Emits an activity event.
        Returns (updated_item, transaction_id).
        """
        now = datetime.now(timezone.utc)
        clean_name = payload.name.strip()
        effective_user_id = user_id or "default-farmer"

        # Calculate costs
        qty = float(payload.quantity)
        unit_price = float(payload.purchase_price or 0.0)
        tot_cost = float(payload.total_cost) if payload.total_cost else (qty * unit_price)

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                # 1. Find existing matching item by (user_id, name) or create new
                item = None
                if payload.item_id:
                    item = db.query(InventoryItem).filter(
                        InventoryItem.id == payload.item_id,
                        InventoryItem.user_id == effective_user_id
                    ).first()

                if not item:
                    item = db.query(InventoryItem).filter(
                        InventoryItem.user_id == effective_user_id,
                        InventoryItem.name.ilike(clean_name)
                    ).first()

                prev_qty = float(item.quantity) if item else 0.0
                new_qty = prev_qty + qty

                if item:
                    item.quantity = new_qty
                    item.purchase_price = unit_price if unit_price > 0 else item.purchase_price
                    item.total_cost = tot_cost
                    if payload.supplier:
                        item.supplier = payload.supplier
                    if payload.expiry_date:
                        item.expiry_date = payload.expiry_date
                    if payload.batch_number:
                        item.batch_number = payload.batch_number
                    if payload.storage_location:
                        item.storage_location = payload.storage_location
                    item.updated_at = now
                else:
                    item_id = str(uuid.uuid4())
                    item = InventoryItem(
                        id=item_id,
                        user_id=effective_user_id,
                        name=clean_name,
                        category=payload.category,
                        brand=payload.brand,
                        description=payload.description,
                        quantity=new_qty,
                        reserved_quantity=0.0,
                        unit=payload.unit,
                        min_threshold=float(payload.min_threshold or 5.0),
                        purchase_price=unit_price,
                        total_cost=tot_cost,
                        supplier=payload.supplier,
                        purchase_date=payload.purchase_date or date.today(),
                        expiry_date=payload.expiry_date,
                        batch_number=payload.batch_number,
                        storage_location=payload.storage_location,
                        status="ACTIVE",
                        created_at=now,
                        updated_at=now,
                    )
                    db.add(item)
                    db.flush()

                # 2. Finance Integration (Record single-entry expense without duplicate records)
                finance_id = None
                should_sync = payload.record_finance_expense if getattr(payload, 'sync_to_finance', None) is None else payload.sync_to_finance
                if should_sync and tot_cost > 0:
                    try:
                        fin_exp = ExpenseModel(
                            id=uuid.uuid4(),
                            farm_id=None,
                            category="Fertilisers" if "fert" in payload.category.lower() else (
                                "Seeds" if "seed" in payload.category.lower() else "Agrochemicals"
                            ),
                            amount=tot_cost,
                            expense_date=payload.purchase_date or date.today(),
                            description=f"Inventory Purchase: Procured {qty} {payload.unit} of {clean_name} ({payload.category})",
                            payment_mode=payload.payment_mode or "Cash",
                            vendor_name=payload.supplier or "Input Store"
                        )
                        db.add(fin_exp)
                        db.flush()
                        finance_id = str(fin_exp.id)
                    except Exception as fe:
                        logger.warning(f"Could not link finance expense directly: {fe}")

                # 3. Create Audit Transaction Record
                tx_id = str(uuid.uuid4())
                tx = InventoryTransaction(
                    id=tx_id,
                    item_id=str(item.id),
                    user_id=effective_user_id,
                    transaction_type="PURCHASE",
                    quantity=qty,
                    unit=payload.unit,
                    previous_balance=prev_qty,
                    new_balance=new_qty,
                    source_module="INVENTORY",
                    related_finance_id=finance_id,
                    reason=f"Procured {qty} {payload.unit} of {clean_name}",
                    notes=payload.description,
                    created_at=now,
                )
                db.add(tx)

                # 4. Activity Event for AI Assistant Awareness
                event = ActivityEvent(
                    id=str(uuid.uuid4()),
                    user_id=effective_user_id,
                    event_type="INVENTORY_PURCHASE",
                    module="INVENTORY",
                    entity_id=str(item.id),
                    description=f"Purchased {qty} {payload.unit} of {clean_name} for ₹{tot_cost:,.2f}",
                    metadata_json={
                        "item_name": clean_name,
                        "quantity": qty,
                        "unit": payload.unit,
                        "total_cost": tot_cost,
                        "transaction_id": tx_id
                    },
                    created_at=now,
                )
                db.add(event)

                db.commit()
                db.refresh(item)
                return self._format_item_response(item), tx_id
            except Exception as e:
                db.rollback()
                logger.error(f"Error recording purchase in DB: {e}")
            finally:
                db.close()

        # In-memory fallback
        self._seed_default_inventory_if_empty(effective_user_id)
        items = self._in_memory_items.setdefault(effective_user_id, [])
        match = next((i for i in items if i["name"].lower() == clean_name.lower()), None)
        prev_qty = match["quantity"] if match else 0.0
        new_qty = prev_qty + qty

        if match:
            match["quantity"] = new_qty
            match["total_cost"] = tot_cost
            match["updated_at"] = now
            item_dict = match
        else:
            item_dict = {
                "id": str(uuid.uuid4()),
                "user_id": effective_user_id,
                "name": clean_name,
                "category": payload.category,
                "brand": payload.brand,
                "description": payload.description,
                "quantity": new_qty,
                "reserved_quantity": 0.0,
                "unit": payload.unit,
                "min_threshold": float(payload.min_threshold or 5.0),
                "purchase_price": unit_price,
                "total_cost": tot_cost,
                "supplier": payload.supplier,
                "purchase_date": payload.purchase_date or date.today(),
                "expiry_date": payload.expiry_date,
                "batch_number": payload.batch_number,
                "storage_location": payload.storage_location,
                "status": "ACTIVE",
                "created_at": now,
                "updated_at": now,
            }
            items.append(item_dict)

        tx_id = str(uuid.uuid4())
        tx_dict = {
            "id": tx_id,
            "item_id": item_dict["id"],
            "user_id": effective_user_id,
            "transaction_type": "PURCHASE",
            "quantity": qty,
            "unit": payload.unit,
            "previous_balance": prev_qty,
            "new_balance": new_qty,
            "source_module": "INVENTORY",
            "related_finance_id": None,
            "reason": f"Procured {qty} {payload.unit} of {clean_name}",
            "notes": payload.description,
            "created_at": now,
        }
        self._in_memory_transactions.setdefault(effective_user_id, []).insert(0, tx_dict)

        return self._format_item_response(item_dict), tx_id

    # ------------------------------------------------------------------------
    # 2. Stock Consumption Operations
    # ------------------------------------------------------------------------
    def record_consumption(self, user_id: str, payload: StockConsumeRequest) -> Tuple[InventoryItemResponse, str]:
        """
        Records actual physical usage of agricultural stock during field activities.
        - Validates sufficient stock exists (prevents unauthorized negative stock).
        - Automatically releases reserved quantity if usage was pre-allocated.
        - Generates immutable CONSUMPTION audit transaction.
        - Logs activity event for AI awareness.
        """
        effective_user_id = user_id or "default-farmer"
        now = datetime.now(timezone.utc)
        qty_to_consume = float(payload.quantity)
        if qty_to_consume <= 0:
            raise ValueError("Consumed quantity must be strictly greater than 0.")

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                # Find item by ID or name
                item = None
                if payload.item_id:
                    item = db.query(InventoryItem).filter(
                        InventoryItem.id == payload.item_id,
                        InventoryItem.user_id == effective_user_id
                    ).first()

                if not item and payload.item_name:
                    item = db.query(InventoryItem).filter(
                        InventoryItem.user_id == effective_user_id,
                        InventoryItem.name.ilike(payload.item_name.strip())
                    ).first()

                if not item:
                    raise ValueError(f"Inventory item '{payload.item_name or payload.item_id}' not found.")

                curr_qty = float(item.quantity)
                if curr_qty < qty_to_consume:
                    raise ValueError(
                        f"Insufficient stock for '{item.name}'. Available: {curr_qty} {item.unit}, Required: {qty_to_consume} {item.unit}."
                    )

                prev_balance = curr_qty
                new_balance = curr_qty - qty_to_consume
                item.quantity = new_balance

                # If this item had reservations, release up to the consumed amount
                if item.reserved_quantity and item.reserved_quantity > 0:
                    item.reserved_quantity = max(0.0, float(item.reserved_quantity) - qty_to_consume)

                item.updated_at = now

                # Create Audit Transaction
                tx_id = str(uuid.uuid4())
                crop_target = getattr(payload, 'crop_type', None) or getattr(payload, 'crop_name', None)
                tx = InventoryTransaction(
                    id=tx_id,
                    item_id=str(item.id),
                    user_id=effective_user_id,
                    transaction_type="CONSUMPTION",
                    quantity=-qty_to_consume,
                    unit=item.unit,
                    previous_balance=prev_balance,
                    new_balance=new_balance,
                    source_module="CROP_MGMT" if crop_target else "INVENTORY",
                    related_task_id=payload.task_id,
                    related_crop=crop_target,
                    related_plot_id=payload.plot_id,
                    reason=payload.reason,
                    notes=payload.notes,
                    created_at=now,
                )
                db.add(tx)

                # Activity Event
                event = ActivityEvent(
                    id=str(uuid.uuid4()),
                    user_id=effective_user_id,
                    event_type="STOCK_CONSUMED",
                    module="CROP_MGMT",
                    entity_id=str(item.id),
                    description=f"Applied {qty_to_consume} {item.unit} of {item.name} for {payload.crop_type or 'field operations'}",
                    metadata_json={
                        "item_name": item.name,
                        "quantity": qty_to_consume,
                        "unit": item.unit,
                        "crop_type": payload.crop_type,
                        "plot_id": payload.plot_id,
                        "transaction_id": tx_id
                    },
                    created_at=now,
                )
                db.add(event)

                db.commit()
                db.refresh(item)
                return self._format_item_response(item), tx_id
            except Exception as e:
                db.rollback()
                logger.error(f"Error consuming stock: {e}")
                raise
            finally:
                db.close()

        # In-memory fallback
        self._seed_default_inventory_if_empty(effective_user_id)
        items = self._in_memory_items.setdefault(effective_user_id, [])
        match = None
        if payload.item_id:
            match = next((i for i in items if i["id"] == payload.item_id), None)
        if not match and payload.item_name:
            match = next((i for i in items if i["name"].lower() == payload.item_name.lower().strip()), None)

        if not match:
            raise ValueError(f"Inventory item '{payload.item_name or payload.item_id}' not found.")

        curr_qty = match["quantity"]
        if curr_qty < qty_to_consume:
            raise ValueError(f"Insufficient stock for '{match['name']}'. Available: {curr_qty}, Required: {qty_to_consume}.")

        prev_balance = curr_qty
        new_balance = curr_qty - qty_to_consume
        match["quantity"] = new_balance
        match["reserved_quantity"] = max(0.0, match.get("reserved_quantity", 0.0) - qty_to_consume)
        match["updated_at"] = now

        tx_id = str(uuid.uuid4())
        tx_dict = {
            "id": tx_id,
            "item_id": match["id"],
            "user_id": effective_user_id,
            "transaction_type": "CONSUMPTION",
            "quantity": -qty_to_consume,
            "unit": match["unit"],
            "previous_balance": prev_balance,
            "new_balance": new_balance,
            "source_module": "INVENTORY",
            "related_task_id": payload.task_id,
            "related_crop": payload.crop_type,
            "related_plot_id": payload.plot_id,
            "reason": payload.reason,
            "notes": payload.notes,
            "created_at": now,
        }
        self._in_memory_transactions.setdefault(effective_user_id, []).insert(0, tx_dict)

        return self._format_item_response(match), tx_id

    # ------------------------------------------------------------------------
    # 3. Manual Adjustment Operations
    # ------------------------------------------------------------------------
    def adjust_stock(self, user_id: str, payload: StockAdjustRequest) -> Tuple[InventoryItemResponse, str]:
        """
        Allows farmers to adjust inventory with a mandatory reason.
        Never silently overwrites quantities.
        """
        effective_user_id = user_id or "default-farmer"
        now = datetime.now(timezone.utc)
        qty_param = float(payload.quantity)

        if not payload.reason or len(payload.reason.strip()) < 3:
            raise ValueError("A clear, valid reason is required for manual stock adjustment.")

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                item = db.query(InventoryItem).filter(
                    InventoryItem.id == payload.item_id,
                    InventoryItem.user_id == effective_user_id
                ).first()

                if not item:
                    raise ValueError(f"Inventory item '{payload.item_id}' not found.")

                prev_balance = float(item.quantity)
                adj_type = payload.adjustment_type.upper()

                if adj_type == "ADD":
                    new_balance = prev_balance + qty_param
                    delta = qty_param
                elif adj_type == "SUBTRACT":
                    if prev_balance < qty_param:
                        raise ValueError(f"Cannot subtract {qty_param} from current balance of {prev_balance}.")
                    new_balance = prev_balance - qty_param
                    delta = -qty_param
                elif adj_type == "SET_EXACT":
                    new_balance = qty_param
                    delta = new_balance - prev_balance
                else:
                    raise ValueError(f"Invalid adjustment type '{payload.adjustment_type}'. Use ADD, SUBTRACT, or SET_EXACT.")

                item.quantity = new_balance
                item.updated_at = now

                tx_id = str(uuid.uuid4())
                tx = InventoryTransaction(
                    id=tx_id,
                    item_id=str(item.id),
                    user_id=effective_user_id,
                    transaction_type="ADJUSTMENT",
                    quantity=delta,
                    unit=item.unit,
                    previous_balance=prev_balance,
                    new_balance=new_balance,
                    source_module="INVENTORY",
                    reason=payload.reason.strip(),
                    notes=payload.notes,
                    created_at=now,
                )
                db.add(tx)

                db.commit()
                db.refresh(item)
                return self._format_item_response(item), tx_id
            except Exception as e:
                db.rollback()
                logger.error(f"Error adjusting stock: {e}")
                raise
            finally:
                db.close()

        # In-memory fallback
        self._seed_default_inventory_if_empty(effective_user_id)
        items = self._in_memory_items.setdefault(effective_user_id, [])
        match = next((i for i in items if i["id"] == payload.item_id), None)
        if not match:
            raise ValueError(f"Inventory item '{payload.item_id}' not found.")

        prev_balance = match["quantity"]
        adj_type = payload.adjustment_type.upper()
        if adj_type == "ADD":
            new_balance = prev_balance + qty_param
            delta = qty_param
        elif adj_type == "SUBTRACT":
            if prev_balance < qty_param:
                raise ValueError(f"Cannot subtract {qty_param} from {prev_balance}.")
            new_balance = prev_balance - qty_param
            delta = -qty_param
        elif adj_type == "SET_EXACT":
            new_balance = qty_param
            delta = new_balance - prev_balance
        else:
            raise ValueError(f"Invalid adjustment type '{payload.adjustment_type}'.")

        match["quantity"] = new_balance
        match["updated_at"] = now

        tx_id = str(uuid.uuid4())
        tx_dict = {
            "id": tx_id,
            "item_id": match["id"],
            "user_id": effective_user_id,
            "transaction_type": "ADJUSTMENT",
            "quantity": delta,
            "unit": match["unit"],
            "previous_balance": prev_balance,
            "new_balance": new_balance,
            "source_module": "INVENTORY",
            "reason": payload.reason.strip(),
            "notes": payload.notes,
            "created_at": now,
        }
        self._in_memory_transactions.setdefault(effective_user_id, []).insert(0, tx_dict)

        return self._format_item_response(match), tx_id

    # ------------------------------------------------------------------------
    # 4. Inventory Query & Listing Operations
    # ------------------------------------------------------------------------
    def list_items(
        self,
        user_id: str,
        category: Optional[str] = None,
        search: Optional[str] = None,
        stock_status: Optional[str] = None,
        sort_by: str = "name"
    ) -> List[InventoryItemResponse]:
        """Lists user items with filtering by category, search query, and stock status."""
        effective_user_id = user_id or "default-farmer"
        results: List[InventoryItemResponse] = []

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                query = db.query(InventoryItem).filter(InventoryItem.user_id == effective_user_id)
                if category and category.lower() != "all":
                    query = query.filter(InventoryItem.category.ilike(f"%{category}%"))
                if search:
                    s = f"%{search.strip()}%"
                    query = query.filter((InventoryItem.name.ilike(s)) | (InventoryItem.brand.ilike(s)))

                items = query.all()
                for it in items:
                    resp = self._format_item_response(it)
                    if stock_status == "low_stock" and not resp.is_low_stock:
                        continue
                    if stock_status == "out_of_stock" and not resp.is_out_of_stock:
                        continue
                    if stock_status == "expiring" and not (resp.is_expiring_soon or resp.is_expired):
                        continue
                    results.append(resp)
            finally:
                db.close()

        if not results and (SessionLocal is None or effective_user_id == "default-farmer"):
            self._seed_default_inventory_if_empty(effective_user_id)
            items = self._in_memory_items.get(effective_user_id, [])
            for it in items:
                resp = self._format_item_response(it)
                if category and category.lower() != "all" and category.lower() not in resp.category.lower():
                    continue
                if search and search.lower() not in resp.name.lower() and (not resp.brand or search.lower() not in resp.brand.lower()):
                    continue
                if stock_status == "low_stock" and not resp.is_low_stock:
                    continue
                if stock_status == "out_of_stock" and not resp.is_out_of_stock:
                    continue
                if stock_status == "expiring" and not (resp.is_expiring_soon or resp.is_expired):
                    continue
                results.append(resp)

        # Sorting
        if sort_by == "quantity":
            results.sort(key=lambda x: x.quantity, reverse=True)
        elif sort_by == "expiry":
            results.sort(key=lambda x: x.expiry_date or date.max)
        else:
            results.sort(key=lambda x: x.name)

        return results

    def get_item_by_id(self, user_id: str, item_id: str) -> Optional[InventoryItemResponse]:
        """Retrieves a single inventory item by ID with multi-tenant check."""
        items = self.list_items(user_id=user_id)
        return next((i for i in items if i.id == item_id), None)

    def get_item(self, item_id: str, user_id: Optional[str] = None) -> Optional[InventoryItemResponse]:
        """Convenience alias for get_item_by_id."""
        effective_user_id = user_id or "default-farmer"
        return self.get_item_by_id(user_id=effective_user_id, item_id=item_id)

    def get_transactions(
        self,
        user_id: str,
        item_id: Optional[str] = None,
        transaction_type: Optional[str] = None,
        limit: int = 50
    ) -> List[InventoryTransactionResponse]:
        """Retrieves auditable transactions."""
        effective_user_id = user_id or "default-farmer"
        tx_list: List[InventoryTransactionResponse] = []

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                query = db.query(InventoryTransaction).filter(InventoryTransaction.user_id == effective_user_id)
                if item_id:
                    query = query.filter(InventoryTransaction.item_id == item_id)
                if transaction_type:
                    query = query.filter(InventoryTransaction.transaction_type == transaction_type.upper())

                records = query.order_by(InventoryTransaction.created_at.desc()).limit(limit).all()
                for r in records:
                    item_name = r.item.name if r.item else "Unknown Resource"
                    cat = r.item.category if r.item else None
                    tx_list.append(
                        InventoryTransactionResponse(
                            id=str(r.id),
                            item_id=str(r.item_id),
                            item_name=item_name,
                            category=cat,
                            user_id=str(r.user_id),
                            transaction_type=r.transaction_type,
                            quantity=float(r.quantity),
                            unit=r.unit,
                            previous_balance=float(r.previous_balance),
                            new_balance=float(r.new_balance),
                            source_module=r.source_module,
                            related_task_id=r.related_task_id,
                            related_finance_id=r.related_finance_id,
                            related_crop=r.related_crop,
                            related_plot_id=r.related_plot_id,
                            reason=r.reason,
                            notes=r.notes,
                            created_at=r.created_at,
                        )
                    )
            finally:
                db.close()

        if not tx_list:
            raw_txs = self._in_memory_transactions.get(effective_user_id, [])
            items = {i["id"]: i for i in self._in_memory_items.get(effective_user_id, [])}
            for t in raw_txs:
                if item_id and t["item_id"] != item_id:
                    continue
                if transaction_type and t["transaction_type"] != transaction_type.upper():
                    continue
                it_obj = items.get(t["item_id"], {})
                tx_list.append(
                    InventoryTransactionResponse(
                        id=t["id"],
                        item_id=t["item_id"],
                        item_name=it_obj.get("name", "Unknown Resource"),
                        category=it_obj.get("category"),
                        user_id=t["user_id"],
                        transaction_type=t["transaction_type"],
                        quantity=float(t["quantity"]),
                        unit=t["unit"],
                        previous_balance=float(t["previous_balance"]),
                        new_balance=float(t["new_balance"]),
                        source_module=t["source_module"],
                        related_task_id=t.get("related_task_id"),
                        related_finance_id=t.get("related_finance_id"),
                        related_crop=t.get("related_crop"),
                        related_plot_id=t.get("related_plot_id"),
                        reason=t["reason"],
                        notes=t.get("notes"),
                        created_at=t["created_at"],
                    )
                )

        return tx_list[:limit]

    # ------------------------------------------------------------------------
    # 5. Dashboard Aggregations (Strict Unit Separation)
    # ------------------------------------------------------------------------
    def get_dashboard_summary(self, user_id: str) -> InventoryDashboardResponse:
        """
        Calculates inventory dashboard statistics.
        CRITICAL: Never combines incompatible units (e.g. 50 kg + 20 liters != 70 kg).
        """
        items = self.list_items(user_id=user_id)
        total_items = len(items)

        low_stock = [i for i in items if i.is_low_stock]
        out_of_stock = [i for i in items if i.is_out_of_stock]
        expiring_soon = [i for i in items if i.is_expiring_soon]
        expired = [i for i in items if i.is_expired]

        # Valuation
        total_val = sum(i.quantity * (i.purchase_price or 0.0) for i in items)

        # Comparable Unit Totals (Grouped strictly by unit)
        unit_map: Dict[str, float] = {}
        for it in items:
            unit_clean = it.unit.lower().strip()
            unit_map[unit_clean] = unit_map.get(unit_clean, 0.0) + it.quantity

        comparable_totals = [
            ComparableUnitSummary(unit=u, total_quantity=round(q, 2))
            for u, q in sorted(unit_map.items())
        ]

        # Category Summaries
        cat_map: Dict[str, Dict[str, Any]] = {}
        for it in items:
            c = it.category
            if c not in cat_map:
                cat_map[c] = {"count": 0, "val": 0.0, "unit_counts": {}}
            cat_map[c]["count"] += 1
            cat_map[c]["val"] += it.quantity * (it.purchase_price or 0.0)
            u = it.unit.lower()
            cat_map[c]["unit_counts"][u] = cat_map[c]["unit_counts"].get(u, 0.0) + it.quantity

        category_summaries = []
        for c, d in cat_map.items():
            qty_strings = [f"{round(q, 1)} {u}" for u, q in d["unit_counts"].items()]
            category_summaries.append(
                CategoryStockSummary(
                    category=c,
                    item_count=d["count"],
                    total_quantity_display=", ".join(qty_strings) or "0",
                    valuation_inr=round(d["val"], 2),
                )
            )

        # Alerts
        active_alerts = []
        for ls in low_stock:
            active_alerts.append(f"Low Stock: {ls.name} ({ls.quantity} {ls.unit} remaining, min {ls.min_threshold} {ls.unit})")
        for os in out_of_stock:
            active_alerts.append(f"Out of Stock: {os.name} is completely exhausted!")
        for es in expiring_soon:
            active_alerts.append(f"Upcoming Expiry: {es.name} expires in {es.days_to_expiry} days.")
        for ex in expired:
            active_alerts.append(f"Expired: {ex.name} has passed its expiry date ({ex.expiry_date}). Do not apply.")

        recent_txs = self.get_transactions(user_id=user_id, limit=5)

        return InventoryDashboardResponse(
            success=True,
            total_items=total_items,
            low_stock_count=len(low_stock),
            out_of_stock_count=len(out_of_stock),
            expiring_soon_count=len(expiring_soon),
            expired_count=len(expired),
            total_inventory_valuation=round(total_val, 2),
            category_summaries=category_summaries,
            comparable_unit_totals=comparable_totals,
            recent_transactions=recent_txs,
            active_alerts=active_alerts,
        )

    # ------------------------------------------------------------------------
    # 6. Farm Calendar Task Operations (Availability Checks & Reservations)
    # ------------------------------------------------------------------------
    def create_task(self, user_id: str, payload: FarmActivityTaskCreate) -> FarmActivityTaskResponse:
        """
        Schedules a field operation.
        Checks inventory availability.
        Does NOT prematurely deduct stock.
        Optionally flags stock as reserved.
        """
        effective_user_id = user_id or "default-farmer"
        now = datetime.now(timezone.utc)
        planned_qty = float(payload.planned_quantity or 0.0)

        # Check stock availability
        avail_qty = None
        proj_qty = None
        is_suff = None
        item_name = None

        if payload.inventory_item_id:
            item = self.get_item_by_id(effective_user_id, payload.inventory_item_id)
            if item:
                item_name = item.name
                avail_qty = item.effective_available_quantity
                proj_qty = max(0.0, avail_qty - planned_qty)
                is_suff = avail_qty >= planned_qty

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                task_id = str(uuid.uuid4())
                task = FarmActivityTask(
                    id=task_id,
                    user_id=effective_user_id,
                    field_id=payload.field_id,
                    title=payload.title,
                    activity_type=payload.activity_type,
                    crop_type=payload.crop_type,
                    plot_name=payload.plot_name,
                    scheduled_date=payload.scheduled_date,
                    inventory_item_id=payload.inventory_item_id,
                    planned_quantity=planned_qty,
                    unit=payload.unit,
                    is_reserved=payload.reserve_stock,
                    status="PLANNED",
                    notes=payload.notes,
                    inventory_deducted=False,
                    created_at=now,
                    updated_at=now,
                )
                db.add(task)

                # If reservation requested, update item.reserved_quantity
                if payload.reserve_stock and payload.inventory_item_id and planned_qty > 0:
                    inv_item = db.query(InventoryItem).filter(InventoryItem.id == payload.inventory_item_id).first()
                    if inv_item:
                        inv_item.reserved_quantity = (inv_item.reserved_quantity or 0.0) + planned_qty

                # Activity Event
                evt = ActivityEvent(
                    id=str(uuid.uuid4()),
                    user_id=effective_user_id,
                    event_type="CALENDAR_TASK_SCHEDULED",
                    module="CALENDAR",
                    entity_id=task_id,
                    description=f"Scheduled '{payload.title}' for {payload.scheduled_date} (Planned: {planned_qty} {payload.unit or 'kg'})",
                    metadata_json={
                        "title": payload.title,
                        "crop_type": payload.crop_type,
                        "planned_quantity": planned_qty
                    },
                    created_at=now,
                )
                db.add(evt)

                db.commit()
                db.refresh(task)

                return FarmActivityTaskResponse(
                    id=str(task.id),
                    user_id=str(task.user_id),
                    field_id=task.field_id,
                    title=task.title,
                    activity_type=task.activity_type,
                    crop_type=task.crop_type,
                    plot_name=task.plot_name,
                    scheduled_date=task.scheduled_date,
                    inventory_item_id=task.inventory_item_id,
                    item_name=item_name,
                    planned_quantity=task.planned_quantity,
                    confirmed_quantity=task.confirmed_quantity,
                    unit=task.unit,
                    is_reserved=task.is_reserved,
                    status=task.status,
                    notes=task.notes,
                    inventory_deducted=task.inventory_deducted,
                    available_stock=avail_qty,
                    projected_stock_after=proj_qty,
                    is_stock_sufficient=is_suff,
                )
            finally:
                db.close()

        # In-memory fallback
        task_id = str(uuid.uuid4())
        task_dict = {
            "id": task_id,
            "user_id": effective_user_id,
            "field_id": payload.field_id,
            "title": payload.title,
            "activity_type": payload.activity_type,
            "crop_type": payload.crop_type,
            "plot_name": payload.plot_name,
            "scheduled_date": payload.scheduled_date,
            "inventory_item_id": payload.inventory_item_id,
            "item_name": item_name,
            "planned_quantity": planned_qty,
            "confirmed_quantity": None,
            "unit": payload.unit,
            "is_reserved": payload.reserve_stock,
            "status": "PLANNED",
            "notes": payload.notes,
            "inventory_deducted": False,
            "available_stock": avail_qty,
            "projected_stock_after": proj_qty,
            "is_stock_sufficient": is_suff,
            "created_at": now,
            "updated_at": now,
        }
        self._in_memory_tasks.setdefault(effective_user_id, []).append(task_dict)
        return FarmActivityTaskResponse(**task_dict)

    def complete_task(
        self,
        user_id: str,
        task_id: str,
        payload: Optional[FarmActivityTaskComplete] = None,
        confirmed_quantity: Optional[float] = None,
        notes: Optional[str] = None
    ) -> FarmActivityTaskResponse:
        """
        Marks an activity as completed.
        Deducts the actual confirmed quantity through the central Inventory Service.
        Guarantees idempotency (prevents duplicate deduction if completed twice).
        """
        effective_user_id = user_id or "default-farmer"
        now = datetime.now(timezone.utc)
        if payload is None:
            payload = FarmActivityTaskComplete(confirmed_quantity=confirmed_quantity, notes=notes)

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                task = db.query(FarmActivityTask).filter(
                    FarmActivityTask.id == task_id,
                    FarmActivityTask.user_id == effective_user_id
                ).first()

                if not task:
                    raise ValueError(f"Task '{task_id}' not found.")

                if task.status == "COMPLETED" and task.inventory_deducted:
                    logger.info(f"Task '{task_id}' was already completed and deducted; avoiding duplicate deduction.")
                    return self._format_task_response(task)

                # Determine actual quantity used
                actual_qty = payload.confirmed_quantity if payload.confirmed_quantity is not None else task.planned_quantity
                actual_qty = float(actual_qty or 0.0)

                # Deduct from inventory if linked
                tx_id = None
                if task.inventory_item_id and actual_qty > 0 and not task.inventory_deducted:
                    consume_req = StockConsumeRequest(
                        item_id=task.inventory_item_id,
                        quantity=actual_qty,
                        unit=task.unit or "kg",
                        activity_type=task.activity_type,
                        crop_type=task.crop_type,
                        plot_id=task.field_id,
                        task_id=task.id,
                        reason=f"Completed task: {task.title}",
                        notes=payload.notes,
                    )
                    _, tx_id = self.record_consumption(effective_user_id, consume_req)
                    task.inventory_deducted = True
                    task.consumption_transaction_id = tx_id

                task.status = "COMPLETED"
                task.confirmed_quantity = actual_qty
                task.completed_at = now
                if payload.notes:
                    task.notes = (task.notes or "") + f" | Completion Notes: {payload.notes}"
                task.updated_at = now

                # Log activity event
                evt = ActivityEvent(
                    id=str(uuid.uuid4()),
                    user_id=effective_user_id,
                    event_type="TASK_COMPLETED",
                    module="CALENDAR",
                    entity_id=task.id,
                    description=f"Completed '{task.title}' (Actual used: {actual_qty} {task.unit})",
                    metadata_json={
                        "title": task.title,
                        "crop_type": task.crop_type,
                        "confirmed_quantity": actual_qty,
                        "transaction_id": tx_id
                    },
                    created_at=now,
                )
                db.add(evt)

                db.commit()
                db.refresh(task)
                return self._format_task_response(task)
            except Exception as e:
                db.rollback()
                logger.error(f"Error completing task: {e}")
                raise
            finally:
                db.close()

        # In-memory fallback
        tasks = self._in_memory_tasks.get(effective_user_id, [])
        match = next((t for t in tasks if t["id"] == task_id), None)
        if not match:
            raise ValueError(f"Task '{task_id}' not found.")

        if match["status"] == "COMPLETED" and match.get("inventory_deducted"):
            return FarmActivityTaskResponse(**match)

        actual_qty = payload.confirmed_quantity if payload.confirmed_quantity is not None else match.get("planned_quantity", 0.0)
        actual_qty = float(actual_qty or 0.0)

        if match.get("inventory_item_id") and actual_qty > 0 and not match.get("inventory_deducted"):
            consume_req = StockConsumeRequest(
                item_id=match["inventory_item_id"],
                quantity=actual_qty,
                unit=match.get("unit", "kg"),
                activity_type=match["activity_type"],
                crop_type=match.get("crop_type"),
                task_id=match["id"],
                reason=f"Completed task: {match['title']}",
            )
            self.record_consumption(effective_user_id, consume_req)
            match["inventory_deducted"] = True

        match["status"] = "COMPLETED"
        match["confirmed_quantity"] = actual_qty
        match["completed_at"] = now
        match["updated_at"] = now
        return FarmActivityTaskResponse(**match)

    def cancel_task(self, user_id: str, task_id: str) -> FarmActivityTaskResponse:
        """Cancels a task and releases any held stock reservations."""
        effective_user_id = user_id or "default-farmer"
        now = datetime.now(timezone.utc)

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                task = db.query(FarmActivityTask).filter(
                    FarmActivityTask.id == task_id,
                    FarmActivityTask.user_id == effective_user_id
                ).first()

                if not task:
                    raise ValueError(f"Task '{task_id}' not found.")

                if task.is_reserved and task.inventory_item_id and task.planned_quantity and not task.inventory_deducted:
                    inv_item = db.query(InventoryItem).filter(InventoryItem.id == task.inventory_item_id).first()
                    if inv_item:
                        inv_item.reserved_quantity = max(0.0, (inv_item.reserved_quantity or 0.0) - task.planned_quantity)

                task.status = "CANCELLED"
                task.is_reserved = False
                task.updated_at = now
                db.commit()
                db.refresh(task)
                return self._format_task_response(task)
            finally:
                db.close()

        tasks = self._in_memory_tasks.get(effective_user_id, [])
        match = next((t for t in tasks if t["id"] == task_id), None)
        if not match:
            raise ValueError(f"Task '{task_id}' not found.")
        match["status"] = "CANCELLED"
        match["is_reserved"] = False
        return FarmActivityTaskResponse(**match)

    def list_tasks(self, user_id: str, status: Optional[str] = None) -> List[FarmActivityTaskResponse]:
        """Lists calendar activity tasks with real-time stock projections."""
        effective_user_id = user_id or "default-farmer"
        results: List[FarmActivityTaskResponse] = []

        if SessionLocal:
            db: Session = SessionLocal()
            try:
                query = db.query(FarmActivityTask).filter(FarmActivityTask.user_id == effective_user_id)
                if status and status.upper() != "ALL":
                    query = query.filter(FarmActivityTask.status == status.upper())
                records = query.order_by(FarmActivityTask.scheduled_date.asc()).all()
                for r in records:
                    results.append(self._format_task_response(r))
            finally:
                db.close()

        if not results:
            # Seed default tasks if empty
            self._seed_default_tasks_if_empty(effective_user_id)
            tasks = self._in_memory_tasks.get(effective_user_id, [])
            for t in tasks:
                if status and status.upper() != "ALL" and t["status"] != status.upper():
                    continue
                results.append(FarmActivityTaskResponse(**t))

        return results

    def _seed_default_tasks_if_empty(self, user_id: str):
        """Seeds default upcoming tasks for calendar demonstration."""
        if user_id in self._in_memory_tasks and len(self._in_memory_tasks[user_id]) > 0:
            return

        items = self.list_items(user_id)
        urea = next((i for i in items if "urea" in i.name.lower()), None)
        dap = next((i for i in items if "dap" in i.name.lower()), None)

        now = datetime.now(timezone.utc)
        defaults = [
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "title": "Top-Dress Nitrogen Application",
                "activity_type": "FERTILIZER",
                "crop_type": "Tomato",
                "plot_name": "Tomato Plot A",
                "scheduled_date": date.today() + timedelta(days=1),
                "inventory_item_id": urea.id if urea else None,
                "item_name": urea.name if urea else "Urea Fertilizer",
                "planned_quantity": 5.0,
                "confirmed_quantity": None,
                "unit": "kg",
                "is_reserved": False,
                "status": "PLANNED",
                "notes": "Apply during early vegetative expansion.",
                "inventory_deducted": False,
                "available_stock": urea.quantity if urea else 50.0,
                "projected_stock_after": (urea.quantity - 5.0) if urea else 45.0,
                "is_stock_sufficient": True,
                "created_at": now,
                "updated_at": now,
            },
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "title": "Basal DAP Application",
                "activity_type": "FERTILIZER",
                "crop_type": "Maize",
                "plot_name": "Central Plot",
                "scheduled_date": date.today() + timedelta(days=3),
                "inventory_item_id": dap.id if dap else None,
                "item_name": dap.name if dap else "DAP Fertilizer",
                "planned_quantity": 10.0,
                "confirmed_quantity": None,
                "unit": "kg",
                "is_reserved": False,
                "status": "PLANNED",
                "notes": "Incorporate during secondary harrowing.",
                "inventory_deducted": False,
                "available_stock": dap.quantity if dap else 25.0,
                "projected_stock_after": (dap.quantity - 10.0) if dap else 15.0,
                "is_stock_sufficient": True,
                "created_at": now,
                "updated_at": now,
            }
        ]
        self._in_memory_tasks[user_id] = defaults

    def _format_task_response(self, task: FarmActivityTask) -> FarmActivityTaskResponse:
        item_name = None
        avail_qty = None
        proj_qty = None
        is_suff = None

        if task.inventory_item_id:
            item = self.get_item_by_id(task.user_id, task.inventory_item_id)
            if item:
                item_name = item.name
                avail_qty = item.effective_available_quantity
                planned = float(task.planned_quantity or 0.0)
                proj_qty = max(0.0, avail_qty - planned)
                is_suff = avail_qty >= planned

        return FarmActivityTaskResponse(
            id=str(task.id),
            user_id=str(task.user_id),
            field_id=task.field_id,
            title=task.title,
            activity_type=task.activity_type,
            crop_type=task.crop_type,
            plot_name=task.plot_name,
            scheduled_date=task.scheduled_date,
            completed_at=task.completed_at,
            inventory_item_id=task.inventory_item_id,
            item_name=item_name,
            planned_quantity=task.planned_quantity,
            confirmed_quantity=task.confirmed_quantity,
            unit=task.unit,
            is_reserved=task.is_reserved,
            status=task.status,
            notes=task.notes,
            inventory_deducted=task.inventory_deducted,
            available_stock=avail_qty,
            projected_stock_after=proj_qty,
            is_stock_sufficient=is_suff,
        )

    # ------------------------------------------------------------------------
    # 7. Digital Twin Live Stock Assessment
    # ------------------------------------------------------------------------
    def get_digital_twin_assessment(self, user_id: str) -> DigitalTwinInventoryAssessmentResponse:
        """
        Calculates live inventory parameters for Digital Twin simulations.
        Distinguishes:
        - Actual physical stock
        - Reserved stock
        - Available stock
        - Planned upcoming consumption
        - Projected future stock
        - Purchase recommendations
        SIMULATION NEVER MODIFIES INVENTORY.
        """
        items = self.list_items(user_id=user_id)
        tasks = self.list_tasks(user_id=user_id, status="PLANNED")

        physical: Dict[str, float] = {}
        reserved: Dict[str, float] = {}
        available: Dict[str, float] = {}
        planned_30d: Dict[str, float] = {}
        projected: Dict[str, float] = {}
        recommended: List[Dict[str, Any]] = []

        # 1. Map physical, reserved, available
        for it in items:
            name = it.name
            p = round(it.quantity, 2)
            r = round(it.reserved_quantity, 2)
            a = round(it.effective_available_quantity, 2)
            physical[name] = p
            reserved[name] = r
            available[name] = a

        # 2. Map planned consumption from upcoming tasks
        for t in tasks:
            if t.item_name and t.planned_quantity:
                planned_30d[t.item_name] = planned_30d.get(t.item_name, 0.0) + float(t.planned_quantity)

        # 3. Calculate projected remaining stock
        for name, avail_qty in available.items():
            planned = planned_30d.get(name, 0.0)
            proj = round(avail_qty - planned, 2)
            projected[name] = proj

            # Check if shortage is projected
            if proj < 0:
                shortage = abs(proj)
                recommended.append({
                    "resource": name,
                    "deficit": shortage,
                    "action": "PURCHASE_REQUIRED",
                    "reason": f"Upcoming tasks require {planned}, but only {avail_qty} is available."
                })
            elif proj <= 5.0 and proj > 0:
                recommended.append({
                    "resource": name,
                    "projected_balance": proj,
                    "action": "REORDER_SOON",
                    "reason": f"Projected balance will be near safety threshold ({proj})."
                })

        return DigitalTwinInventoryAssessmentResponse(
            success=True,
            physical_stock=physical,
            reserved_stock=reserved,
            available_stock=available,
            planned_consumption_30d=planned_30d,
            projected_remaining_stock=projected,
            recommended_purchases=recommended,
            is_live_data=len(items) > 0,
            notes="Real-time synchronized data from Centralized Inventory Service."
        )


# Singleton Instance
inventory_service = InventoryService()
