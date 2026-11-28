"""
inventory.py
SQLAlchemy database models for Smart Centralized Inventory Management (Member 3 - D24 / Unified Core).
Includes:
1. InventoryItem: Source of truth for physical agricultural stock.
2. InventoryTransaction: Immutable audit trail for every change in inventory.
3. FarmActivityTask: Scheduled and completed farm tasks linked to inventory and plots.
4. ActivityEvent: Central activity-awareness event log for AI and operational auditing.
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
    Central source of truth for all agricultural inputs and supplies.
    Supports fertilizers, seeds, pesticides, manure, tools, and equipment.
    Scoped strictly by user_id for multi-tenant isolation.
    """
    __tablename__ = "inventory_items"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
    farm_id = Column(String(36), nullable=True, index=True)

    # Descriptive identification
    name = Column(String(255), nullable=False, index=True)  # e.g., "Urea Fertilizer", "DAP", "Hybrid Maize Seeds"
    category = Column(String(100), nullable=False, index=True)  # Fertilizers, Seeds, Pesticides, Fungicides, etc.
    brand = Column(String(255), nullable=True)  # e.g., "IFFCO", "Pioneer", "Syngenta", "Bayer"
    description = Column(Text, nullable=True)

    # Quantitative stock levels
    quantity = Column(Float, nullable=False, default=0.0)  # Current physically available stock
    reserved_quantity = Column(Float, nullable=False, default=0.0)  # Allocated for upcoming scheduled tasks
    unit = Column(String(50), nullable=False, default="kg")  # kg, bags, liters, packets, units
    min_threshold = Column(Float, nullable=False, default=5.0)  # Triggers low-stock warning

    # Procurement & financial valuation
    purchase_price = Column(Numeric(12, 2), nullable=True, default=0.0)  # Unit cost
    total_cost = Column(Numeric(12, 2), nullable=True, default=0.0)  # Latest total purchase cost
    supplier = Column(String(255), nullable=True)  # Dealer / Mandi store
    purchase_date = Column(Date, default=date.today, nullable=True)

    # Lifecycle & storage
    expiry_date = Column(Date, nullable=True, index=True)
    batch_number = Column(String(100), nullable=True)
    storage_location = Column(String(255), nullable=True)  # e.g., "Main Farm Shed", "Storage Bin 2"
    status = Column(String(50), default="ACTIVE", nullable=False)  # ACTIVE, ARCHIVED, EXPIRED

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


class InventoryTransaction(Base):
    """
    Auditable, immutable ledger recording every stock-in, stock-out, or adjustment.
    """
    __tablename__ = "inventory_transactions"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    item_id = Column(String(36), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id = Column(String(36), nullable=False, index=True)

    # Transaction classification
    transaction_type = Column(
        String(50),
        nullable=False,
        index=True
    )  # PURCHASE, CONSUMPTION, ADJUSTMENT, RESERVED, RESERVATION_RELEASED, RETURN, EXPIRED

    # Quantity changes
    quantity = Column(Float, nullable=False)  # Amount added (+) or deducted (-)
    unit = Column(String(50), nullable=False)
    previous_balance = Column(Float, nullable=False)
    new_balance = Column(Float, nullable=False)

    # Operational traceability
    source_module = Column(String(100), nullable=False, default="INVENTORY")  # INVENTORY, CALENDAR, CROP_MGMT, FINANCE, CHATBOT
    related_task_id = Column(String(36), nullable=True, index=True)
    related_finance_id = Column(String(36), nullable=True, index=True)
    related_crop = Column(String(100), nullable=True)
    related_plot_id = Column(String(36), nullable=True)

    # Audit remarks
    reason = Column(String(255), nullable=False)  # e.g., "Procured 50 kg Urea", "Top dressing Maize Plot 1", "Physical count adjustment"
    notes = Column(Text, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)

    # Relationships
    item = relationship("InventoryItem", back_populates="transactions")


class FarmActivityTask(Base, TimestampMixin):
    """
    Operational field activities and calendar tasks linked to inventory and plots.
    Allows planned tasks to check resource availability without premature deductions.
    """
    __tablename__ = "farm_activity_tasks"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), nullable=False, index=True)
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
    user_id = Column(String(36), nullable=False, index=True)
    event_type = Column(String(100), nullable=False, index=True)  # INVENTORY_PURCHASE, STOCK_CONSUMED, TASK_COMPLETED, SIMULATION_RUN, etc.
    module = Column(String(100), nullable=False)  # INVENTORY, CALENDAR, CROP_MGMT, DIGITAL_TWIN, FINANCE, CHATBOT
    entity_id = Column(String(36), nullable=True)
    description = Column(String(500), nullable=False)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), nullable=False, index=True)
