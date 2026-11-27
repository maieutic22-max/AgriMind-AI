// --------------------------------------------------------------------------
// Smart Agricultural Inventory TypeScript Definitions
// --------------------------------------------------------------------------

export type InventoryCategory =
  | 'SEEDS'
  | 'FERTILIZERS'
  | 'PESTICIDES'
  | 'MACHINERY_SPARES'
  | 'IRRIGATION_PACKAGING'
  | 'OTHER';

export type StockStatus = 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';

export interface InventoryItem {
  id: string;
  farm_id?: string | null;
  item_code: string;
  name: string;
  category: InventoryCategory | string;
  brand_manufacturer?: string | null;
  current_quantity: number;
  unit: string;
  cost_per_unit: number;
  total_valuation: number;
  min_threshold: number;
  purchase_date: string;
  expiry_date?: string | null;
  storage_location?: string | null;
  batch_lot_number?: string | null;
  notes?: string | null;
  created_at?: string | null;
  // Computed alert flags
  is_low_stock: boolean;
  stock_status: StockStatus | string;
  is_expired: boolean;
  is_expiring_soon: boolean;
  days_until_expiry?: number | null;
}

export interface InventoryItemCreatePayload {
  item_code?: string;
  name: string;
  category: string;
  brand_manufacturer?: string;
  current_quantity: number;
  unit: string;
  cost_per_unit: number;
  min_threshold?: number;
  purchase_date?: string;
  expiry_date?: string;
  storage_location?: string;
  batch_lot_number?: string;
  notes?: string;
}

export interface InventoryItemUpdatePayload {
  name?: string;
  category?: string;
  brand_manufacturer?: string;
  unit?: string;
  cost_per_unit?: number;
  min_threshold?: number;
  expiry_date?: string;
  storage_location?: string;
  batch_lot_number?: string;
  notes?: string;
}

export interface StockAddPayload {
  quantity: number;
  cost_per_unit?: number;
  reference_no?: string;
  handled_by: string;
  transaction_date?: string;
  notes?: string;
}

export interface StockUsePayload {
  quantity: number;
  target_field_plot?: string;
  purpose_activity?: string;
  handled_by: string;
  transaction_date?: string;
  notes?: string;
}

export interface InventoryTransaction {
  id: string;
  item_id: string;
  item_name?: string | null;
  item_code?: string | null;
  category?: string | null;
  transaction_type: 'ADD_STOCK' | 'USE_STOCK' | 'ADJUSTMENT' | 'RETURN' | string;
  quantity: number;
  unit: string;
  cost_per_unit?: number | null;
  total_cost?: number | null;
  transaction_date: string;
  reference_no?: string | null;
  target_field_plot?: string | null;
  purpose_activity?: string | null;
  handled_by: string;
  notes?: string | null;
  created_at?: string | null;
}

export interface CategorySummaryItem {
  category: string;
  item_count: number;
  total_valuation: number;
  low_stock_count: number;
  expiring_count: number;
}

export interface InventoryAlertItem {
  item_id: string;
  item_code: string;
  item_name: string;
  category: string;
  alert_type: 'LOW_STOCK' | 'EXPIRED' | 'EXPIRING_SOON' | string;
  message: string;
  severity: 'CRITICAL' | 'WARNING' | 'INFO' | string;
  current_quantity: number;
  unit: string;
}

export interface InventoryDashboardSummary {
  total_items: number;
  total_valuation: number;
  total_in_stock: number;
  low_stock_alerts_count: number;
  expiring_soon_count: number;
  expired_count: number;
  categories_summary: CategorySummaryItem[];
  active_alerts: InventoryAlertItem[];
}

export interface InventoryReportResponse {
  generated_at: string;
  total_items: number;
  total_valuation: number;
  categories_breakdown: CategorySummaryItem[];
  low_stock_items: InventoryItem[];
  expired_items: InventoryItem[];
  expiring_soon_items: InventoryItem[];
  total_consumed_value_recent: number;
}
