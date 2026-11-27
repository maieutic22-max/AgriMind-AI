import uuid
from datetime import datetime, date
from sqlalchemy import Column, String, Float, ForeignKey, Date, Text
from sqlalchemy.dialects.postgresql import UUID

from app.database.base import Base, TimestampMixin


class InventoryItem(Base, TimestampMixin):
    """
    Agricultural farm input materials: seeds, fertilizers, pesticides, and other supplies.
    """
    __tablename__ = "inventory_items"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    farm_id = Column(UUID(as_uuid=True), ForeignKey("farms.id", ondelete="CASCADE"), nullable=True, index=True)
    item_code = Column(String(50), nullable=False, unique=True, index=True)
    name = Column(String(150), nullable=False, index=True)
    category = Column(String(50), nullable=False, index=True)  # SEEDS, FERTILIZERS, PESTICIDES, MACHINERY_SPARES, IRRIGATION_PACKAGING, OTHER
    brand_manufacturer = Column(String(150), nullable=True)
    current_quantity = Column(Float, nullable=False, default=0.0)
    unit = Column(String(30), nullable=False, default="kg")  # kg, bags, liters, packets, bottles, units
    cost_per_unit = Column(Float, nullable=False, default=0.0)  # Standard ₹ / unit
    total_valuation = Column(Float, nullable=False, default=0.0)  # current_quantity * cost_per_unit
    min_threshold = Column(Float, nullable=False, default=10.0)  # Low-stock alert threshold
    purchase_date = Column(Date, default=date.today, nullable=False)
    expiry_date = Column(Date, nullable=True)
    storage_location = Column(String(150), nullable=True)  # Storage room, shelf, or bin
    batch_lot_number = Column(String(100), nullable=True)
    notes = Column(Text, nullable=True)

    def to_dict(self):
        return {
            "id": str(self.id),
            "farm_id": str(self.farm_id) if self.farm_id else None,
            "item_code": self.item_code,
            "name": self.name,
            "category": self.category,
            "brand_manufacturer": self.brand_manufacturer,
            "current_quantity": float(self.current_quantity),
            "unit": self.unit,
            "cost_per_unit": float(self.cost_per_unit),
            "total_valuation": float(self.total_valuation),
            "min_threshold": float(self.min_threshold),
            "purchase_date": self.purchase_date.isoformat() if self.purchase_date else None,
            "expiry_date": self.expiry_date.isoformat() if self.expiry_date else None,
            "storage_location": self.storage_location,
            "batch_lot_number": self.batch_lot_number,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class InventoryTransaction(Base, TimestampMixin):
    """
    Stock movements: stock purchases / intake (ADD_STOCK), field usage applications (USE_STOCK), and adjustments.
    """
    __tablename__ = "inventory_transactions"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4, index=True)
    item_id = Column(UUID(as_uuid=True), ForeignKey("inventory_items.id", ondelete="CASCADE"), nullable=False, index=True)
    transaction_type = Column(String(30), nullable=False)  # ADD_STOCK, USE_STOCK, ADJUSTMENT, RETURN
    quantity = Column(Float, nullable=False)
    unit = Column(String(30), nullable=False)
    cost_per_unit = Column(Float, nullable=True)
    total_cost = Column(Float, nullable=True)
    transaction_date = Column(Date, default=date.today, nullable=False)
    reference_no = Column(String(100), nullable=True)  # Bill / invoice no or application work order
    target_field_plot = Column(String(150), nullable=True)  # Destination plot for USE_STOCK
    purpose_activity = Column(String(150), nullable=True)  # e.g., Basal dressing, Pest control spray
    handled_by = Column(String(100), nullable=False)
    notes = Column(Text, nullable=True)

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
