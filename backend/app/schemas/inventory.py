from typing import List, Optional, Dict
from pydantic import BaseModel, Field


# --------------------------------------------------------------------------
# Inventory Item Schemas
# --------------------------------------------------------------------------
class InventoryItemCreate(BaseModel):
    item_code: Optional[str] = Field(None, max_length=50, description="SKU or Item Code, e.g. INV-SD-001")
    name: str = Field(..., min_length=2, max_length=150, description="Material/Input Name")
    category: str = Field(default="SEEDS", description="SEEDS, FERTILIZERS, PESTICIDES, MACHINERY_SPARES, IRRIGATION_PACKAGING, OTHER")
    brand_manufacturer: Optional[str] = Field(None, max_length=150, description="Manufacturer or Supplier")
    current_quantity: float = Field(..., ge=0, description="Initial available stock quantity")
    unit: str = Field(default="kg", max_length=30, description="Unit: kg, bags, liters, packets, bottles, units")
    cost_per_unit: float = Field(..., ge=0, description="Purchase unit cost in ₹")
    min_threshold: float = Field(default=10.0, ge=0, description="Minimum threshold for low-stock warning")
    purchase_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    expiry_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    storage_location: Optional[str] = Field(None, max_length=150, description="Storage room, shelf, or locker")
    batch_lot_number: Optional[str] = Field(None, max_length=100, description="Manufacturer Batch/Lot No.")
    notes: Optional[str] = None


class InventoryItemUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    brand_manufacturer: Optional[str] = None
    unit: Optional[str] = None
    cost_per_unit: Optional[float] = Field(None, ge=0)
    min_threshold: Optional[float] = Field(None, ge=0)
    expiry_date: Optional[str] = None
    storage_location: Optional[str] = None
    batch_lot_number: Optional[str] = None
    notes: Optional[str] = None


class InventoryItemResponse(BaseModel):
    id: str
    farm_id: Optional[str] = None
    item_code: str
    name: str
    category: str
    brand_manufacturer: Optional[str] = None
    current_quantity: float
    unit: str
    cost_per_unit: float
    total_valuation: float
    min_threshold: float
    purchase_date: str
    expiry_date: Optional[str] = None
    storage_location: Optional[str] = None
    batch_lot_number: Optional[str] = None
    notes: Optional[str] = None
    created_at: Optional[str] = None
    # Derived Alert Statuses
    is_low_stock: bool = False
    stock_status: str = "IN_STOCK"  # IN_STOCK, LOW_STOCK, OUT_OF_STOCK
    is_expired: bool = False
    is_expiring_soon: bool = False
    days_until_expiry: Optional[int] = None


# --------------------------------------------------------------------------
# Stock Movement Transaction Schemas
# --------------------------------------------------------------------------
class StockAddRequest(BaseModel):
    quantity: float = Field(..., gt=0, description="Quantity to add to inventory")
    cost_per_unit: Optional[float] = Field(None, ge=0, description="Cost per unit in ₹ if updated")
    reference_no: Optional[str] = Field(None, max_length=100, description="Invoice or purchase receipt reference")
    handled_by: str = Field(..., min_length=2, max_length=100, description="Person receiving or recording stock")
    transaction_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    notes: Optional[str] = None


class StockUseRequest(BaseModel):
    quantity: float = Field(..., gt=0, description="Quantity consumed or applied to field")
    target_field_plot: Optional[str] = Field(None, max_length=150, description="Destination field or crop plot")
    purpose_activity: Optional[str] = Field(None, max_length=150, description="Purpose, e.g. Basal fertilizer, Aphid spray")
    handled_by: str = Field(..., min_length=2, max_length=100, description="Operator or applicator")
    transaction_date: Optional[str] = Field(None, description="ISO Date string YYYY-MM-DD")
    notes: Optional[str] = None


class InventoryTransactionResponse(BaseModel):
    id: str
    item_id: str
    item_name: Optional[str] = None
    item_code: Optional[str] = None
    category: Optional[str] = None
    transaction_type: str  # ADD_STOCK, USE_STOCK, ADJUSTMENT, RETURN
    quantity: float
    unit: str
    cost_per_unit: Optional[float] = None
    total_cost: Optional[float] = None
    transaction_date: str
    reference_no: Optional[str] = None
    target_field_plot: Optional[str] = None
    purpose_activity: Optional[str] = None
    handled_by: str
    notes: Optional[str] = None
    created_at: Optional[str] = None


# --------------------------------------------------------------------------
# Dashboard & Reports Schemas
# --------------------------------------------------------------------------
class CategorySummaryItem(BaseModel):
    category: str
    item_count: int
    total_valuation: float
    low_stock_count: int
    expiring_count: int


class InventoryAlertItem(BaseModel):
    item_id: str
    item_code: str
    item_name: str
    category: str
    alert_type: str  # LOW_STOCK, EXPIRED, EXPIRING_SOON
    message: str
    severity: str  # CRITICAL, WARNING, INFO
    current_quantity: float
    unit: str


class InventoryDashboardSummary(BaseModel):
    total_items: int
    total_valuation: float
    total_in_stock: int
    low_stock_alerts_count: int
    expiring_soon_count: int
    expired_count: int
    categories_summary: List[CategorySummaryItem]
    active_alerts: List[InventoryAlertItem]


class InventoryReportResponse(BaseModel):
    generated_at: str
    total_items: int
    total_valuation: float
    categories_breakdown: List[CategorySummaryItem]
    low_stock_items: List[InventoryItemResponse]
    expired_items: List[InventoryItemResponse]
    expiring_soon_items: List[InventoryItemResponse]
    total_consumed_value_recent: float
