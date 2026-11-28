"""
inventory.py
SQLAlchemy database models for Smart Centralized Inventory Management.
Unifies Member 3 (Farm Management / Input Operations) and Member 4 (AI Assistant / Activity-Aware Memory).
"""

import uuid
from datetime import date, datetime, timezone
from sqlalchemy import (
    Column,
    String,
    Numeric,
    Float,
    Date,
    DateTime,
    Text,
    Boolean,
    ForeignKey,
    Index,
    JSON
)
from sqlalchemy.orm import relationship

from app.database.base import Base, TimestampMixin


class InventoryItem(Base, TimestampMixin):
    """
    Central source of truth for all agricultural inputs and supplies:
    seeds, fertilizers, pesticides, manure, machinery spares, tools, and equipment.
    Compatible with Member 3 operations and Member 4 activity-aware memory.
    """
    __tablename__ = "inventory_items"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, default="default-farmer", index=True)
    farm_id = Column(String(36), nullable=True, index=True)
    item_code = Column(String(50), nullable=True, unique=True, index=True)

    # Descriptive identification
    name = Column(String(255), nullable=False, index=True)  # e.g., "Urea Fertilizer", "DAP", "Hybrid Maize Seeds"
    category = Column(String(100), nullable=False, index=True)  # Fertilizers, Seeds, Pesticides, etc.
    brand = Column(String(255), nullable=True)  # e.g., "IFFCO", "Pioneer", "Syngenta", "Bayer"
    brand_manufacturer = Column(String(255), nullable=True)
    description = Column(Text, nullable=True)

    # Quantitative stock levels
    quantity = Column(Float, nullable=False, default=0.0)  # Current physically available stock
    current_quantity = Column(Float, nullable=False, default=0.0)
    reserved_quantity = Column(Float, nullable=False, default=0.0)  # Allocated for upcoming scheduled tasks
    unit = Column(String(50), nullable=False, default="kg")  # kg, bags, liters, packets, units
    min_threshold = Column(Float, nullable=False, default=5.0)  # Triggers low-stock warning

    # Procurement & financial valuation
    purchase_price = Column(Numeric(12, 2), nullable=True, default=0.0)  # Unit cost
    cost_per_unit = Column(Float, nullable=False, default=0.0)  # Standard ₹ / unit
    total_cost = Column(Numeric(12, 2), nullable=True, default=0.0)  # Latest total purchase cost
    total_valuation = Column(Float, nullable=False, default=0.0)  # current_quantity * cost_per_unit
    supplier = Column(String(255), nullable=True)  # Dealer / Mandi store
    purchase_date = Column(Date, default=date.today, nullable=True)

    # Lifecycle & storage
    expiry_date = Column(Date, nullable=True, index=True)
    batch_number = Column(String(100), nullable=True)
    batch_lot_number = Column(String(100), nullable=True)
    storage_location = Column(String(255), nullable=True)  # e.g., "Main Farm Shed", "Storage Bin 2"
    status = Column(String(50), default="ACTIVE", nullable=False)  # ACTIVE, ARCHIVED, EXPIRED
    notes = Column(Text, nullable=True)

    # Relationships
    transactions = relationship(
        "InventoryTransaction",
        back_populates="item",
        cascade="all, delete-orphan",
        order_by="desc(InventoryTransaction.created_at)"
    )

    __table_args__ = (
        Index("ix_inv_user_category", "user_id", "category"),
        Index("ix_inv_user_name", "user_id", "name"),
    )

    def to_dict(self):
        effective_qty = float(self.current_quantity or self.quantity or 0.0)
        unit_cost = float(self.cost_per_unit or self.purchase_price or 0.0)
        return {
            "id": str(self.id),
            "farm_id": str(self.farm_id) if self.farm_id else None,
            "user_id": str(self.user_id),
            "item_code": self.item_code or f"INV-{self.category[:2].upper()}-{str(self.id)[:6]}",
            "name": self.name,
            "category": self.category,
            "brand_manufacturer": self.brand_manufacturer or self.brand,
            "brand": self.brand or self.brand_manufacturer,
            "current_quantity": effective_qty,
            "quantity": effective_qty,
            "reserved_quantity": float(self.reserved_quantity or 0.0),
            "unit": self.unit,
            "cost_per_unit": unit_cost,
            "purchase_price": unit_cost,
            "total_valuation": float(self.total_valuation or (effective_qty * unit_cost)),
            "min_threshold": float(self.min_threshold or 5.0),
            "purchase_date": self.purchase_date.isoformat() if self.purchase_date else None,
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date else None,
            "storage_location": self.storage_location,
            "batch_lot_number": self.batch_lot_number or self.batch_number,
            "notes": self.notes or self.description,
            "status": self.status,
            "created_at": self.created_at.isoformat() if hasattr(self, "created_at") and self.created_at else None,
        }


class InventoryTransaction(Base):
    """
    Auditable, immutable ledger recording every stock-in, stock-out, or adjustment.
    """
    __tablename__ = "inventory_transactions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, default="default-farmer", index=True)

    # Transaction classification
    transaction_type = Column(
        String(50),
        nullable=False,
        index=True
    )  # ADD_STOCK, USE_STOCK, PURCHASE, CONSUMPTION, ADJUSTMENT, RESERVED, RETURN, EXPIRED

    # Quantity changes
    quantity = Column(Float, nullable=False)  # Amount added (+) or deducted (-)
    unit = Column(String(50), nullable=False)
    previous_balance = Column(Float, nullable=False, default=0.0)
    new_balance = Column(Float, nullable=False, default=0.0)
    cost_per_unit = Column(Float, nullable=True)
    total_cost = Column(Float, nullable=True)
    transaction_date = Column(Date, default=date.today, nullable=False)
    reference_no = Column(String(100), nullable=True)
    target_field_plot = Column(String(150), nullable=True)
    purpose_activity = Column(String(150), nullable=True)
    handled_by = Column(String(100), nullable=False, default="Balram Farmer")

    # Operational traceability
    source_module = Column(String(100), nullable=False, default="INVENTORY")  # INVENTORY, CALENDAR, CROP_MGMT, FINANCE, CHATBOT
    related_task_id = Column(String(36), nullable=True, index=True)
    related_finance_id = Column(String(36), nullable=True, index=True)
    related_crop = Column(String(100), nullable=True)
    related_plot_id = Column(String(36), nullable=True)

    # Audit remarks
    reason = Column(String(255), nullable=False, default="Inventory movement")
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)

    # Relationships
    item = relationship("InventoryItem", back_populates="transactions")

    def to_dict(self):
        return {
            "id": str(self.id),
            "item_id": str(self.item_id),
            "transaction_type": self.transaction_type,
            "quantity": float(self.quantity),
            "unit": self.unit,
            "cost_per_unit": float(self.cost_per_unit) if self.cost_per_unit is not None else None,
            "total_cost": float(self.total_cost) if self.total_cost is not None else None,
            "transaction_date": self.transaction_date.isoformat() if self.transaction_date else None,
            "reference_no": self.reference_no,
            "target_field_plot": self.target_field_plot,
            "purpose_activity": self.purpose_activity,
            "handled_by": self.handled_by,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class FarmActivityTask(Base, TimestampMixin):
    """
    Operational field activities and calendar tasks linked to inventory and plots.
    Allows planned tasks to check resource availability without premature deductions.
    """
    __tablename__ = "farm_activity_tasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, default="default-farmer", index=True)
    farm_id = Column(String(36), nullable=True, index=True)
    field_id = Column(String(36), nullable=True, index=True)  # Links to FarmField / Plot

    title = Column(String(255), nullable=False)  # e.g., "Apply Urea to Tomato Plot A"
    activity_type = Column(String(100), nullable=False, index=True)  # FERTILIZER, PESTICIDE, SOWING, IRRIGATION, HARVEST, SCOUTING
    crop_type = Column(String(100), nullable=True)
    plot_name = Column(String(255), nullable=True)

    scheduled_date = Column(Date, default=date.today, nullable=False, index=True)
    completed_at = Column(DateTime, nullable=True)

    # Inventory resource requirements
    inventory_item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="SET NULL"), nullable=True)
    planned_quantity = Column(Float, nullable=True, default=0.0)
    confirmed_quantity = Column(Float, nullable=True)  # Actual amount confirmed upon completion
    unit = Column(String(50), nullable=True, default="kg")
    is_reserved = Column(Boolean, default=False, nullable=False)

    # Task status
    status = Column(String(50), default="PLANNED", nullable=False, index=True)  # PLANNED, IN_PROGRESS, COMPLETED, CANCELLED
    notes = Column(Text, nullable=True)

    # Deduplication protection
    inventory_deducted = Column(Boolean, default=False, nullable=False)
    consumption_transaction_id = Column(String(36), nullable=True)


class ActivityEvent(Base):
    """
    Central event log capturing meaningful farmer activities across modules
    (purchases, completed field applications, simulations, disease diagnostics).
    Used by AI Assistant for activity-aware intelligence.
    """
    __tablename__ = "activity_events"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, default="default-farmer", index=True)
    event_type = Column(String(100), nullable=False, index=True)  # INVENTORY_PURCHASE, STOCK_CONSUMED, TASK_COMPLETED, SIMULATION_RUN, etc.
    module = Column(String(100), nullable=False)  # INVENTORY, CALENDAR, CROP_MGMT, DIGITAL_TWIN, FINANCE, CHATBOT
    entity_id = Column(String(36), nullable=True)
    description = Column(String(500), nullable=False)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
