import { apiClient } from './api';
import {
  InventoryItem,
  InventoryItemCreatePayload,
  InventoryItemUpdatePayload,
  StockAddPayload,
  StockUsePayload,
  InventoryTransaction,
  InventoryDashboardSummary,
  InventoryReportResponse,
  InventoryAlertItem,
} from '../types/inventory';

const IT1_ID = '88880000-1111-2222-3333-444455556661';
const IT2_ID = '88880000-1111-2222-3333-444455556662';
const IT3_ID = '88880000-1111-2222-3333-444455556663';
const IT4_ID = '88880000-1111-2222-3333-444455556664';
const IT5_ID = '88880000-1111-2222-3333-444455556665';
const IT6_ID = '88880000-1111-2222-3333-444455556666';
const IT7_ID = '88880000-1111-2222-3333-444455556667';
const IT8_ID = '88880000-1111-2222-3333-444455556668';

const TODAY_STR = new Date().toISOString().split('T')[0];

const FALLBACK_ITEMS: InventoryItem[] = [
  {
    id: IT1_ID,
    item_code: 'INV-SD-001',
    name: 'Hybrid Maize Seeds - Pioneer 3396',
    category: 'SEEDS',
    brand_manufacturer: 'Corteva Agriscience',
    current_quantity: 45.0,
    unit: 'kg',
    cost_per_unit: 280.0,
    total_valuation: 12600.0,
    min_threshold: 15.0,
    purchase_date: '2026-10-20',
    expiry_date: '2027-10-20',
    storage_location: 'Seed Room - Shelf S1',
    batch_lot_number: 'BN-MZ-2026-X11',
    notes: 'Treated seeds with high germination percentage (> 92%).',
    created_at: '2026-10-20T10:00:00Z',
    is_low_stock: false,
    stock_status: 'IN_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 327,
  },
  {
    id: IT2_ID,
    item_code: 'INV-SD-002',
    name: 'Tomato F1 Hybrid Seeds - Abhinav',
    category: 'SEEDS',
    brand_manufacturer: 'Seminis / Bayer',
    current_quantity: 0.3,
    unit: 'kg',
    cost_per_unit: 3800.0,
    total_valuation: 1140.0,
    min_threshold: 0.5,
    purchase_date: '2026-09-25',
    expiry_date: '2027-05-25',
    storage_location: 'Seed Room - Cold Cabinet',
    batch_lot_number: 'BN-TM-9081',
    notes: 'High yield indeterminate hybrid. Need reorder before nursery sowing.',
    created_at: '2026-09-25T11:00:00Z',
    is_low_stock: true,
    stock_status: 'LOW_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 179,
  },
  {
    id: IT3_ID,
    item_code: 'INV-FT-001',
    name: 'IFFCO Neem Coated Urea (46% N)',
    category: 'FERTILIZERS',
    brand_manufacturer: 'IFFCO Cooperative',
    current_quantity: 12.0,
    unit: 'bags',
    cost_per_unit: 268.0,
    total_valuation: 3216.0,
    min_threshold: 5.0,
    purchase_date: '2026-10-25',
    expiry_date: '2027-10-25',
    storage_location: 'Dry Input Shed A - Pallet 1',
    batch_lot_number: 'LOT-UR-550',
    notes: '50kg standard moisture-proof bags. Essential for vegetative growth.',
    created_at: '2026-10-25T09:30:00Z',
    is_low_stock: false,
    stock_status: 'IN_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 332,
  },
  {
    id: IT4_ID,
    item_code: 'INV-FT-002',
    name: 'Muriate of Potash (MOP 0-0-60)',
    category: 'FERTILIZERS',
    brand_manufacturer: 'IPL (Indian Potash Ltd)',
    current_quantity: 2.0,
    unit: 'bags',
    cost_per_unit: 1700.0,
    total_valuation: 3400.0,
    min_threshold: 4.0,
    purchase_date: '2026-09-20',
    expiry_date: '2027-09-20',
    storage_location: 'Dry Input Shed A - Pallet 2',
    batch_lot_number: 'LOT-MOP-221',
    notes: 'Crucial for grain filling and root development. Reorder requested.',
    created_at: '2026-09-20T14:00:00Z',
    is_low_stock: true,
    stock_status: 'LOW_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 297,
  },
  {
    id: IT5_ID,
    item_code: 'INV-PS-001',
    name: 'Chlorpyrifos 20% EC Insecticide',
    category: 'PESTICIDES',
    brand_manufacturer: 'Tata Rallis',
    current_quantity: 4.0,
    unit: 'liters',
    cost_per_unit: 520.0,
    total_valuation: 2080.0,
    min_threshold: 2.0,
    purchase_date: '2026-10-28',
    expiry_date: '2027-05-28',
    storage_location: 'Chemical Safety Locker - Shelf C2',
    batch_lot_number: 'RALLIS-CP-88',
    notes: 'Broad-spectrum contact insecticide for stem borer and cutworms.',
    created_at: '2026-10-28T12:00:00Z',
    is_low_stock: false,
    stock_status: 'IN_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 182,
  },
  {
    id: IT6_ID,
    item_code: 'INV-PS-002',
    name: 'Bio-Neem Organic Insect Repellent (10,000 PPM)',
    category: 'PESTICIDES',
    brand_manufacturer: 'Multiplex Agro',
    current_quantity: 10.0,
    unit: 'liters',
    cost_per_unit: 390.0,
    total_valuation: 3900.0,
    min_threshold: 5.0,
    purchase_date: '2026-11-12',
    expiry_date: '2027-11-12',
    storage_location: 'Chemical Safety Locker - Shelf C1',
    batch_lot_number: 'MP-NEEM-104',
    notes: 'Certified organic botanical repellent for preventive sucking pest sprays.',
    created_at: '2026-11-12T10:15:00Z',
    is_low_stock: false,
    stock_status: 'IN_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: 350,
  },
  {
    id: IT7_ID,
    item_code: 'INV-PS-003',
    name: 'Mancozeb 75% WP Contact Fungicide',
    category: 'PESTICIDES',
    brand_manufacturer: 'UPL Saaf',
    current_quantity: 1.5,
    unit: 'kg',
    cost_per_unit: 680.0,
    total_valuation: 1020.0,
    min_threshold: 2.0,
    purchase_date: '2026-09-15',
    expiry_date: '2026-12-12', // 15 days left
    storage_location: 'Chemical Safety Locker - Shelf C3',
    batch_lot_number: 'UPL-MN-771',
    notes: 'Effective against early blight and leaf spots. Utilize on next spray round before expiry.',
    created_at: '2026-09-15T15:00:00Z',
    is_low_stock: true,
    stock_status: 'LOW_STOCK',
    is_expired: false,
    is_expiring_soon: true,
    days_until_expiry: 15,
  },
  {
    id: IT8_ID,
    item_code: 'INV-IR-001',
    name: 'Drip Irrigation Lateral Pipe 16mm',
    category: 'MACHINERY_SPARES',
    brand_manufacturer: 'Jain Irrigation Systems',
    current_quantity: 350.0,
    unit: 'units',
    cost_per_unit: 14.0,
    total_valuation: 4900.0,
    min_threshold: 100.0,
    purchase_date: '2026-09-18',
    expiry_date: null,
    storage_location: 'Hardware Yard - Bay H1',
    batch_lot_number: 'JISL-DR-2026',
    notes: 'Inline dripper spacing 40cm. Used for row crop irrigation maintenance.',
    created_at: '2026-09-18T16:30:00Z',
    is_low_stock: false,
    stock_status: 'IN_STOCK',
    is_expired: false,
    is_expiring_soon: false,
    days_until_expiry: null,
  },
];

const FALLBACK_TRANSACTIONS: InventoryTransaction[] = [
  {
    id: 'tr-1',
    item_id: IT1_ID,
    item_name: 'Hybrid Maize Seeds - Pioneer 3396',
    item_code: 'INV-SD-001',
    category: 'SEEDS',
    transaction_type: 'ADD_STOCK',
    quantity: 50.0,
    unit: 'kg',
    cost_per_unit: 280.0,
    total_cost: 14000.0,
    transaction_date: '2026-10-20',
    reference_no: 'BILL-AGRI-10992',
    target_field_plot: null,
    purpose_activity: 'Initial seasonal seed procurement',
    handled_by: 'Balram Farmer',
    notes: 'Purchased from Nashik Krishi Seva Kendra',
    created_at: '2026-10-20T10:30:00Z',
  },
  {
    id: 'tr-2',
    item_id: IT1_ID,
    item_name: 'Hybrid Maize Seeds - Pioneer 3396',
    item_code: 'INV-SD-001',
    category: 'SEEDS',
    transaction_type: 'USE_STOCK',
    quantity: 5.0,
    unit: 'kg',
    cost_per_unit: 280.0,
    total_cost: 1400.0,
    transaction_date: '2026-11-10',
    reference_no: 'APP-FL-01',
    target_field_plot: 'North Plot - Maize 3.0 ac',
    purpose_activity: 'Gap filling & line re-sowing',
    handled_by: 'Kailash Jadhav',
    notes: 'Re-sown along northern row ends after light rain.',
    created_at: '2026-11-10T08:00:00Z',
  },
  {
    id: 'tr-3',
    item_id: IT3_ID,
    item_name: 'IFFCO Neem Coated Urea (46% N)',
    item_code: 'INV-FT-001',
    category: 'FERTILIZERS',
    transaction_type: 'USE_STOCK',
    quantity: 4.0,
    unit: 'bags',
    cost_per_unit: 268.0,
    total_cost: 1072.0,
    transaction_date: '2026-11-12',
    reference_no: 'APP-FL-02',
    target_field_plot: 'North Plot - Maize 3.0 ac',
    purpose_activity: 'First top-dressing after weeding',
    handled_by: 'Kailash Jadhav',
    notes: 'Applied 200 kg along crop root zones prior to furrow irrigation.',
    created_at: '2026-11-12T09:30:00Z',
  },
  {
    id: 'tr-4',
    item_id: IT6_ID,
    item_name: 'Bio-Neem Organic Insect Repellent (10,000 PPM)',
    item_code: 'INV-PS-002',
    category: 'PESTICIDES',
    transaction_type: 'USE_STOCK',
    quantity: 2.0,
    unit: 'liters',
    cost_per_unit: 390.0,
    total_cost: 780.0,
    transaction_date: TODAY_STR,
    reference_no: 'APP-FL-03',
    target_field_plot: 'South Plot - Tomato 1.5 ac',
    purpose_activity: 'Preventive whitefly & thrips foliar spray',
    handled_by: 'Pandurang Shinde',
    notes: 'Mixed 5ml/L with knapsack battery sprayer.',
    created_at: '2026-11-27T08:45:00Z',
  },
];

export const inventoryApi = {
  /**
   * Get high-level Inventory KPIs & Dashboard summary
   */
  async getDashboard(): Promise<InventoryDashboardSummary> {
    try {
      const res = await apiClient.get<InventoryDashboardSummary>('/inventory/dashboard');
      return res.data;
    } catch {
      const totalVal = FALLBACK_ITEMS.reduce((s, i) => s + i.total_valuation, 0);
      const lowStockCount = FALLBACK_ITEMS.filter((i) => i.is_low_stock).length;
      const expiringSoonCount = FALLBACK_ITEMS.filter((i) => i.is_expiring_soon).length;

      return {
        total_items: FALLBACK_ITEMS.length,
        total_valuation: Math.round(totalVal),
        total_in_stock: FALLBACK_ITEMS.filter((i) => i.stock_status === 'IN_STOCK').length,
        low_stock_alerts_count: lowStockCount,
        expiring_soon_count: expiringSoonCount,
        expired_count: 0,
        categories_summary: [
          { category: 'SEEDS', item_count: 2, total_valuation: 13740.0, low_stock_count: 1, expiring_count: 0 },
          { category: 'FERTILIZERS', item_count: 2, total_valuation: 6616.0, low_stock_count: 1, expiring_count: 0 },
          { category: 'PESTICIDES', item_count: 3, total_valuation: 7000.0, low_stock_count: 1, expiring_count: 1 },
          { category: 'MACHINERY_SPARES', item_count: 1, total_valuation: 4900.0, low_stock_count: 0, expiring_count: 0 },
        ],
        active_alerts: [
          {
            item_id: IT7_ID,
            item_code: 'INV-PS-003',
            item_name: 'Mancozeb 75% WP Contact Fungicide',
            category: 'PESTICIDES',
            alert_type: 'EXPIRING_SOON',
            message: 'Expiring in 15 days (2026-12-12). Utilize promptly.',
            severity: 'WARNING',
            current_quantity: 1.5,
            unit: 'kg',
          },
          {
            item_id: IT2_ID,
            item_code: 'INV-SD-002',
            item_name: 'Tomato F1 Hybrid Seeds - Abhinav',
            category: 'SEEDS',
            alert_type: 'LOW_STOCK',
            message: 'Current stock (0.3 kg) is below threshold (0.5 kg).',
            severity: 'WARNING',
            current_quantity: 0.3,
            unit: 'kg',
          },
          {
            item_id: IT4_ID,
            item_code: 'INV-FT-002',
            item_name: 'Muriate of Potash (MOP 0-0-60)',
            category: 'FERTILIZERS',
            alert_type: 'LOW_STOCK',
            message: 'Current stock (2 bags) is below threshold (4 bags).',
            severity: 'WARNING',
            current_quantity: 2.0,
            unit: 'bags',
          },
        ],
      };
    }
  },

  /**
   * List inventory items with optional filters
   */
  async listItems(params?: {
    category?: string;
    stock_status?: string;
    expiry_status?: string;
    search?: string;
  }): Promise<InventoryItem[]> {
    try {
      const res = await apiClient.get<InventoryItem[]>('/inventory/items', { params });
      return res.data;
    } catch {
      let list = [...FALLBACK_ITEMS];
      if (params?.category && params.category !== 'ALL') {
        list = list.filter((i) => i.category === params.category);
      }
      if (params?.stock_status && params.stock_status !== 'ALL') {
        list = list.filter((i) => i.stock_status === params.stock_status);
      }
      if (params?.expiry_status && params.expiry_status !== 'ALL') {
        if (params.expiry_status === 'EXPIRING_SOON') {
          list = list.filter((i) => i.is_expiring_soon);
        } else if (params.expiry_status === 'EXPIRED') {
          list = list.filter((i) => i.is_expired);
        } else if (params.expiry_status === 'OK') {
          list = list.filter((i) => !i.is_expired && !i.is_expiring_soon);
        }
      }
      if (params?.search) {
        const s = params.search.toLowerCase();
        list = list.filter(
          (i) =>
            i.name.toLowerCase().includes(s) ||
            i.item_code.toLowerCase().includes(s) ||
            (i.brand_manufacturer || '').toLowerCase().includes(s) ||
            (i.storage_location || '').toLowerCase().includes(s)
        );
      }
      return list;
    }
  },

  /**
   * Create a new inventory item
   */
  async createItem(payload: InventoryItemCreatePayload): Promise<InventoryItem> {
    try {
      const res = await apiClient.post<InventoryItem>('/inventory/items', payload);
      return res.data;
    } catch {
      const prefix = payload.category.slice(0, 2).toUpperCase();
      const code = payload.item_code || `INV-${prefix}-${String(FALLBACK_ITEMS.length + 1).padStart(3, '0')}`;
      const qty = Number(payload.current_quantity);
      const cost = Number(payload.cost_per_unit);
      const minT = Number(payload.min_threshold || 10.0);

      const newItem: InventoryItem = {
        id: `inv-${Date.now()}`,
        item_code: code,
        name: payload.name,
        category: payload.category,
        brand_manufacturer: payload.brand_manufacturer,
        current_quantity: qty,
        unit: payload.unit,
        cost_per_unit: cost,
        total_valuation: Math.round(qty * cost * 10) / 10,
        min_threshold: minT,
        purchase_date: payload.purchase_date || TODAY_STR,
        expiry_date: payload.expiry_date || null,
        storage_location: payload.storage_location,
        batch_lot_number: payload.batch_lot_number,
        notes: payload.notes,
        created_at: new Date().toISOString(),
        is_low_stock: qty <= minT,
        stock_status: qty === 0 ? 'OUT_OF_STOCK' : qty <= minT ? 'LOW_STOCK' : 'IN_STOCK',
        is_expired: false,
        is_expiring_soon: false,
        days_until_expiry: null,
      };

      FALLBACK_ITEMS.unshift(newItem);
      return newItem;
    }
  },

  /**
   * Update inventory item
   */
  async updateItem(itemId: string, payload: InventoryItemUpdatePayload): Promise<InventoryItem> {
    try {
      const res = await apiClient.put<InventoryItem>(`/inventory/items/${itemId}`, payload);
      return res.data;
    } catch {
      const idx = FALLBACK_ITEMS.findIndex((i) => i.id === itemId);
      if (idx !== -1) {
        FALLBACK_ITEMS[idx] = { ...FALLBACK_ITEMS[idx], ...payload };
        return FALLBACK_ITEMS[idx];
      }
      return FALLBACK_ITEMS[0];
    }
  },

  /**
   * Delete item
   */
  async deleteItem(itemId: string): Promise<void> {
    try {
      await apiClient.delete(`/inventory/items/${itemId}`);
    } catch {
      const idx = FALLBACK_ITEMS.findIndex((i) => i.id === itemId);
      if (idx !== -1) {
        FALLBACK_ITEMS.splice(idx, 1);
      }
    }
  },

  /**
   * Restock item (Add Stock)
   */
  async addStock(itemId: string, payload: StockAddPayload): Promise<InventoryItem> {
    try {
      const res = await apiClient.post<InventoryItem>(`/inventory/items/${itemId}/add-stock`, payload);
      return res.data;
    } catch {
      const item = FALLBACK_ITEMS.find((i) => i.id === itemId);
      if (item) {
        item.current_quantity += Number(payload.quantity);
        item.total_valuation = Math.round(item.current_quantity * item.cost_per_unit * 10) / 10;
        item.is_low_stock = item.current_quantity <= item.min_threshold;
        item.stock_status = item.current_quantity <= item.min_threshold ? 'LOW_STOCK' : 'IN_STOCK';

        FALLBACK_TRANSACTIONS.unshift({
          id: `tr-${Date.now()}`,
          item_id: item.id,
          item_name: item.name,
          item_code: item.item_code,
          category: item.category,
          transaction_type: 'ADD_STOCK',
          quantity: Number(payload.quantity),
          unit: item.unit,
          cost_per_unit: payload.cost_per_unit || item.cost_per_unit,
          total_cost: Number(payload.quantity) * (payload.cost_per_unit || item.cost_per_unit),
          transaction_date: payload.transaction_date || TODAY_STR,
          reference_no: payload.reference_no || 'MANUAL-RESTOCK',
          target_field_plot: null,
          purpose_activity: 'Stock replenishment',
          handled_by: payload.handled_by,
          notes: payload.notes,
          created_at: new Date().toISOString(),
        });
        return item;
      }
      return FALLBACK_ITEMS[0];
    }
  },

  /**
   * Consume item for field application (Use Stock)
   */
  async useStock(itemId: string, payload: StockUsePayload): Promise<InventoryItem> {
    try {
      const res = await apiClient.post<InventoryItem>(`/inventory/items/${itemId}/use-stock`, payload);
      return res.data;
    } catch {
      const item = FALLBACK_ITEMS.find((i) => i.id === itemId);
      if (item) {
        const useQty = Number(payload.quantity);
        if (useQty > item.current_quantity) {
          throw new Error('Insufficient stock balance.');
        }
        item.current_quantity = Math.max(0, item.current_quantity - useQty);
        item.total_valuation = Math.round(item.current_quantity * item.cost_per_unit * 10) / 10;
        item.is_low_stock = item.current_quantity <= item.min_threshold;
        item.stock_status =
          item.current_quantity === 0
            ? 'OUT_OF_STOCK'
            : item.current_quantity <= item.min_threshold
            ? 'LOW_STOCK'
            : 'IN_STOCK';

        FALLBACK_TRANSACTIONS.unshift({
          id: `tr-${Date.now()}`,
          item_id: item.id,
          item_name: item.name,
          item_code: item.item_code,
          category: item.category,
          transaction_type: 'USE_STOCK',
          quantity: useQty,
          unit: item.unit,
          cost_per_unit: item.cost_per_unit,
          total_cost: useQty * item.cost_per_unit,
          transaction_date: payload.transaction_date || TODAY_STR,
          reference_no: 'FIELD-USAGE',
          target_field_plot: payload.target_field_plot || 'General Plot',
          purpose_activity: payload.purpose_activity || 'Field application',
          handled_by: payload.handled_by,
          notes: payload.notes,
          created_at: new Date().toISOString(),
        });
        return item;
      }
      return FALLBACK_ITEMS[0];
    }
  },

  /**
   * List transaction history
   */
  async listTransactions(params?: {
    item_id?: string;
    transaction_type?: string;
    category?: string;
  }): Promise<InventoryTransaction[]> {
    try {
      const res = await apiClient.get<InventoryTransaction[]>('/inventory/transactions', { params });
      return res.data;
    } catch {
      let list = [...FALLBACK_TRANSACTIONS];
      if (params?.item_id) {
        list = list.filter((t) => t.item_id === params.item_id);
      }
      if (params?.transaction_type && params.transaction_type !== 'ALL') {
        list = list.filter((t) => t.transaction_type === params.transaction_type);
      }
      if (params?.category && params.category !== 'ALL') {
        list = list.filter((t) => t.category === params.category);
      }
      return list;
    }
  },

  /**
   * Get active alerts
   */
  async getAlerts(): Promise<InventoryAlertItem[]> {
    try {
      const res = await apiClient.get<InventoryAlertItem[]>('/inventory/alerts');
      return res.data;
    } catch {
      const dash = await this.getDashboard();
      return dash.active_alerts;
    }
  },

  /**
   * Get inventory valuation & reorder report
   */
  async getReports(): Promise<InventoryReportResponse> {
    try {
      const res = await apiClient.get<InventoryReportResponse>('/inventory/reports');
      return res.data;
    } catch {
      const dash = await this.getDashboard();
      return {
        generated_at: new Date().toISOString(),
        total_items: FALLBACK_ITEMS.length,
        total_valuation: dash.total_valuation,
        categories_breakdown: dash.categories_summary,
        low_stock_items: FALLBACK_ITEMS.filter((i) => i.is_low_stock),
        expired_items: FALLBACK_ITEMS.filter((i) => i.is_expired),
        expiring_soon_items: FALLBACK_ITEMS.filter((i) => i.is_expiring_soon),
        total_consumed_value_recent: 3252.0,
      };
    }
  },
};
