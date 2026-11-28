export type InventoryCategory =
  | 'Fertilizers'
  | 'Seeds'
  | 'Pesticides'
  | 'Fungicides'
  | 'Herbicides'
  | 'Soil Amendments'
  | 'Animal Feed'
  | 'Fuel & Lubricants'
  | 'Irrigation Supplies'
  | 'Tools & Spares'
  | 'Harvesting Supplies'
  | 'Other';

export interface InventoryItem {
  id: string;
  user_id: string;
  farm_id?: string | null;
  name: string;
  category: InventoryCategory;
  brand?: string | null;
  description?: string | null;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  unit: string;
  min_threshold: number;
  purchase_price: number;
  total_cost: number;
  supplier?: string | null;
  purchase_date?: string | null;
  expiry_date?: string | null;
  days_to_expiry?: number | null;
  batch_number?: string | null;
  storage_location?: string | null;
  status: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'EXPIRED';
  is_low_stock: boolean;
  is_out_of_stock: boolean;
  is_expiring_soon: boolean;
  is_expired: boolean;
  created_at: string;
  updated_at: string;
}

export interface InventoryTransaction {
  id: string;
  item_id: string;
  item_name: string;
  category: string;
  user_id: string;
  transaction_type: 'PURCHASE' | 'CONSUMPTION' | 'ADJUSTMENT' | 'TASK_ALLOCATION' | 'TASK_RELEASE' | 'WASTE';
  quantity: number;
  unit: string;
  previous_balance: number;
  new_balance: number;
  source_module: string;
  related_task_id?: string | null;
  related_finance_id?: string | null;
  related_crop?: string | null;
  related_plot_id?: string | null;
  reason?: string | null;
  notes?: string | null;
  created_at: string;
}

export interface FarmActivityTask {
  id: string;
  user_id: string;
  title: string;
  activity_type: string;
  crop_type?: string | null;
  plot_name?: string | null;
  scheduled_date: string;
  inventory_item_id?: string | null;
  item_name?: string | null;
  planned_quantity?: number | null;
  confirmed_quantity?: number | null;
  unit?: string | null;
  is_reserved: boolean;
  status: 'PLANNED' | 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  inventory_deducted: boolean;
  consumption_transaction_id?: string | null;
  available_stock?: number | null;
  projected_stock_after?: number | null;
  is_stock_sufficient?: boolean | null;
  notes?: string | null;
  created_at: string;
}

export interface ComparableUnitTotal {
  unit: string;
  total_quantity: number;
}

export interface CategoryBreakdown {
  category: string;
  item_count: number;
  total_value: number;
}

export interface InventoryDashboard {
  total_items: number;
  total_inventory_valuation: number;
  low_stock_count: number;
  out_of_stock_count: number;
  expiring_soon_count: number;
  expired_count: number;
  active_alerts: string[];
  comparable_unit_totals: ComparableUnitTotal[];
  category_breakdown: CategoryBreakdown[];
}

export interface StockPurchaseRequest {
  name: string;
  category: InventoryCategory;
  quantity: number;
  unit: string;
  min_threshold?: number;
  purchase_price?: number;
  supplier?: string;
  purchase_date?: string;
  expiry_date?: string;
  batch_number?: string;
  storage_location?: string;
  description?: string;
  sync_to_finance?: boolean;
  payment_mode?: string;
}

export interface StockConsumeRequest {
  item_id: string;
  quantity: number;
  activity_type: string;
  crop_name?: string;
  plot_id?: string;
  reason?: string;
  notes?: string;
}

export interface StockAdjustRequest {
  item_id: string;
  adjustment_type: 'ADD' | 'SUBTRACT' | 'SET_EXACT';
  quantity: number;
  reason: string;
  notes?: string;
}

export interface FarmActivityTaskCreate {
  title: string;
  activity_type: string;
  scheduled_date: string;
  crop_type?: string;
  plot_name?: string;
  inventory_item_id?: string;
  planned_quantity?: number;
  unit?: string;
  reserve_stock?: boolean;
  notes?: string;
}

export interface DigitalTwinInventoryAssessment {
  status: string;
  evaluation_date: string;
  total_unique_items: number;
  total_valuation_inr: number;
  stock_sufficiency_status: 'SUFFICIENT' | 'WARNING' | 'CRITICAL';
  items: Array<{
    item_id: string;
    item_name: string;
    category: string;
    physical_stock: number;
    reserved_stock: number;
    available_stock: number;
    planned_consumption_30d: number;
    projected_balance_30d: number;
    unit: string;
    sufficiency_rating: string;
    days_to_expiry: number | null;
  }>;
  shortages_detected: string[];
  purchase_recommendations: string[];
}
