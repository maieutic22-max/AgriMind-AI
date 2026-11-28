"""
inventory.py
Pydantic schemas for Smart Centralized Inventory Management.
"""

import datetime
from datetime import date as dt_date, datetime as dt_datetime
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field, ConfigDict


INVENTORY_CATEGORIES = [
    "Fertilizers",
    "Seeds",
    "Pesticides",
    "Fungicides",
    "Herbicides",
    "Insecticides",
    "Organic manure",
    "Biofertilizers",
    "Agricultural equipment",
    "Tools",
    "Irrigation supplies",
    "Other agricultural resources"
]


# ---------------------------------------------------------------------------
# Inventory Item Schemas
# ---------------------------------------------------------------------------
class InventoryItemBase(BaseModel):
    name: str = Field(..., min_length=2, max_length=255, description="Resource item name, e.g. Urea, DAP, Hybrid Maize Seeds")
    category: str = Field(..., description="Category from approved agricultural input categories")
    brand: Optional[str] = Field(None, max_length=255, description="Brand or manufacturer, e.g. IFFCO, Bayer, Syngenta")
    description: Optional[str] = Field(None, description="Optional notes or specifications")
    quantity: float = Field(default=0.0, ge=0.0, description="Available physical quantity")
    unit: str = Field(default="kg", max_length=50, description="Unit of measurement: kg, bags, liters, packets, units")
    min_threshold: float = Field(default=5.0, ge=0.0, description="Low stock warning threshold")
    purchase_price: Optional[float] = Field(default=0.0, ge=0.0, description="Unit purchase price in INR")
    total_cost: Optional[float] = Field(default=0.0, ge=0.0, description="Total purchase cost in INR")
    supplier: Optional[str] = Field(None, max_length=255, description="Dealer or supplier vendor")
    purchase_date: Optional[dt_date] = Field(default_factory=dt_date.today, description="Date of purchase")
    expiry_date: Optional[dt_date] = Field(None, description="Product expiration date")
    batch_number: Optional[str] = Field(None, max_length=100, description="Manufacturer batch / lot number")
    storage_location: Optional[str] = Field(None, max_length=255, description="On-farm storage place")


class InventoryItemCreate(InventoryItemBase):
    farm_id: Optional[str] = None


class InventoryItemUpdate(BaseModel):
    name: Optional[str] = None
    category: Optional[str] = None
    brand: Optional[str] = None
    description: Optional[str] = None
    min_threshold: Optional[float] = None
    purchase_price: Optional[float] = None
    supplier: Optional[str] = None
    expiry_date: Optional[dt_date] = None
    batch_number: Optional[str] = None
    storage_location: Optional[str] = None


class InventoryItemResponse(InventoryItemBase):
    id: str
    user_id: str
    farm_id: Optional[str] = None
    reserved_quantity: float = 0.0
    effective_available_quantity: float = 0.0
    status: str = "ACTIVE"
    is_low_stock: bool = False
    is_out_of_stock: bool = False
    is_expiring_soon: bool = False
    is_expired: bool = False
    days_to_expiry: Optional[int] = None
    created_at: Optional[dt_datetime] = None
    updated_at: Optional[dt_datetime] = None

    model_config = ConfigDict(from_attributes=True)


class InventoryItemListResponse(BaseModel):
    success: bool = True
    items: List[InventoryItemResponse]
    total: int


# ---------------------------------------------------------------------------
# Transaction Schemas
# ---------------------------------------------------------------------------
class InventoryTransactionResponse(BaseModel):
    id: str
    item_id: str
    item_name: Optional[str] = None
    category: Optional[str] = None
    user_id: str
    transaction_type: str
    quantity: float
    unit: str
    previous_balance: float
    new_balance: float
    source_module: str
    related_task_id: Optional[str] = None
    related_finance_id: Optional[str] = None
    related_crop: Optional[str] = None
    related_plot_id: Optional[str] = None
    reason: str
    notes: Optional[str] = None
    created_at: dt_datetime

    model_config = ConfigDict(from_attributes=True)


class TransactionListResponse(BaseModel):
    success: bool = True
    transactions: List[InventoryTransactionResponse]
    total: int


# ---------------------------------------------------------------------------
# Operational Action Requests (Purchase, Consume, Adjust)
# ---------------------------------------------------------------------------
class StockPurchaseRequest(BaseModel):
    item_id: Optional[str] = Field(None, description="Existing item UUID if replenishing stock; omit to create new item")
    name: str = Field(..., min_length=2, max_length=255, description="Resource name, e.g. Urea, DAP")
    category: str = Field(default="Fertilizers", description="Resource category")
    brand: Optional[str] = Field(None, description="Brand name")
    description: Optional[str] = None
    quantity: float = Field(..., gt=0.0, description="Purchased quantity to add")
    unit: str = Field(default="kg", description="Unit of measurement")
    purchase_price: Optional[float] = Field(default=0.0, ge=0.0, description="Unit cost in ₹")
    total_cost: Optional[float] = Field(default=0.0, ge=0.0, description="Total expense amount in ₹")
    supplier: Optional[str] = Field(None, description="Vendor / Krishi Kendra")
    purchase_date: Optional[dt_date] = Field(default_factory=dt_date.today)
    expiry_date: Optional[dt_date] = None
    batch_number: Optional[str] = None
    storage_location: Optional[str] = None
    min_threshold: Optional[float] = Field(default=5.0, ge=0.0)
    record_finance_expense: bool = Field(default=True, description="Automatically record single-entry expense in Finance module")
    sync_to_finance: Optional[bool] = Field(default=None, description="Alias for record_finance_expense")
    payment_mode: str = Field(default="Cash", description="Cash, UPI, Bank Transfer, Credit")


class StockConsumeRequest(BaseModel):
    item_id: Optional[str] = Field(None, description="Item ID if known, otherwise searched by name")
    item_name: Optional[str] = Field(None, description="Resource name to match (e.g. Urea)")
    quantity: float = Field(..., gt=0.0, description="Actual quantity consumed")
    unit: Optional[str] = Field(default="kg", description="Unit")
    activity_type: str = Field(default="FERTILIZER_APPLICATION", description="Field operation type")
    crop_type: Optional[str] = Field(None, description="Crop receiving treatment, e.g. Tomato, Maize")
    crop_name: Optional[str] = Field(None, description="Alias for crop_type")
    plot_id: Optional[str] = Field(None, description="Field plot identifier")
    task_id: Optional[str] = Field(None, description="Associated calendar task ID")
    reason: Optional[str] = Field(default="Field Consumption", description="Clear purpose of usage")
    notes: Optional[str] = None
    consumption_date: Optional[dt_date] = Field(default_factory=dt_date.today)


class StockAdjustRequest(BaseModel):
    item_id: str = Field(..., description="Inventory item UUID to adjust")
    adjustment_type: str = Field(..., description="Action: 'ADD', 'SUBTRACT', or 'SET_EXACT'")
    quantity: float = Field(..., ge=0.0, description="Adjustment quantity")
    reason: str = Field(..., min_length=3, max_length=255, description="Mandatory audit reason (damaged, loss, stock audit, etc.)")
    notes: Optional[str] = None


# ---------------------------------------------------------------------------
# Farm Calendar Task Schemas
# ---------------------------------------------------------------------------
class FarmActivityTaskCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=255)
    activity_type: str = Field(default="FERTILIZER", description="FERTILIZER, PESTICIDE, SOWING, IRRIGATION, HARVEST, SCOUTING")
    crop_type: Optional[str] = None
    plot_name: Optional[str] = None
    field_id: Optional[str] = None
    scheduled_date: Optional[dt_date] = Field(default_factory=dt_date.today)
    inventory_item_id: Optional[str] = None
    planned_quantity: Optional[float] = Field(default=0.0, ge=0.0)
    unit: Optional[str] = Field(default="kg")
    reserve_stock: bool = Field(default=False, description="Reserve stock ahead of time without deducting")
    notes: Optional[str] = None


class FarmActivityTaskComplete(BaseModel):
    confirmed_quantity: Optional[float] = Field(None, ge=0.0, description="Actual quantity used in the field. If omitted, uses planned_quantity.")
    notes: Optional[str] = None


class FarmActivityTaskResponse(BaseModel):
    id: str
    user_id: str
    farm_id: Optional[str] = None
    field_id: Optional[str] = None
    title: str
    activity_type: str
    crop_type: Optional[str] = None
    plot_name: Optional[str] = None
    scheduled_date: dt_date
    completed_at: Optional[dt_datetime] = None
    inventory_item_id: Optional[str] = None
    item_name: Optional[str] = None
    planned_quantity: Optional[float] = 0.0
    confirmed_quantity: Optional[float] = None
    unit: Optional[str] = "kg"
    is_reserved: bool = False
    status: str = "PLANNED"
    notes: Optional[str] = None
    inventory_deducted: bool = False

    # Dynamic inventory check fields
    available_stock: Optional[float] = None
    projected_stock_after: Optional[float] = None
    is_stock_sufficient: Optional[bool] = None

    model_config = ConfigDict(from_attributes=True)


class FarmActivityTaskListResponse(BaseModel):
    success: bool = True
    tasks: List[FarmActivityTaskResponse]
    total: int


# ---------------------------------------------------------------------------
# Dashboard & Valuation Summary
# ---------------------------------------------------------------------------
class CategoryStockSummary(BaseModel):
    category: str
    item_count: int
    total_quantity_display: str
    valuation_inr: float


class ComparableUnitSummary(BaseModel):
    unit: str
    total_quantity: float


class InventoryDashboardResponse(BaseModel):
    success: bool = True
    total_items: int
    low_stock_count: int
    out_of_stock_count: int
    expiring_soon_count: int
    expired_count: int
    total_inventory_valuation: float
    category_summaries: List[CategoryStockSummary]
    comparable_unit_totals: List[ComparableUnitSummary]
    recent_transactions: List[InventoryTransactionResponse]
    active_alerts: List[str]


# ---------------------------------------------------------------------------
# Digital Twin Assessment Schema
# ---------------------------------------------------------------------------
class DigitalTwinInventoryAssessmentResponse(BaseModel):
    success: bool = True
    physical_stock: Dict[str, float]  # item_name -> physical quantity
    reserved_stock: Dict[str, float]  # item_name -> reserved quantity
    available_stock: Dict[str, float]  # physical - reserved
    planned_consumption_30d: Dict[str, float]  # Upcoming calendar tasks
    projected_remaining_stock: Dict[str, float]  # available - planned
    recommended_purchases: List[Dict[str, Any]]
    is_live_data: bool = True
    notes: str
