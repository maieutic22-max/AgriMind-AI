import { apiClient } from '../../services/api';
import {
  InventoryDashboard,
  InventoryItem,
  InventoryTransaction,
  FarmActivityTask,
  StockPurchaseRequest,
  StockConsumeRequest,
  StockAdjustRequest,
  FarmActivityTaskCreate,
  DigitalTwinInventoryAssessment,
} from './types';

export const inventoryApi = {
  // Dashboard & Metrics
  async getDashboard(): Promise<InventoryDashboard> {
    const res = await apiClient.get<InventoryDashboard>('/inventory/dashboard');
    return res.data;
  },

  // Items CRUD & Inspection
  async getItems(category?: string, search?: string): Promise<InventoryItem[]> {
    const params: Record<string, string> = {};
    if (category && category !== 'ALL') params.category = category;
    if (search && search.trim() !== '') params.search = search.trim();
    const res = await apiClient.get<{ total: number; items: InventoryItem[] }>('/inventory', { params });
    return res.data.items;
  },

  async getItem(id: string): Promise<InventoryItem> {
    const res = await apiClient.get<InventoryItem>(`/inventory/${id}`);
    return res.data;
  },

  // Core Operations
  async recordPurchase(payload: StockPurchaseRequest): Promise<InventoryItem> {
    const res = await apiClient.post<InventoryItem>('/inventory/purchase', payload);
    return res.data;
  },

  async recordConsumption(payload: StockConsumeRequest): Promise<InventoryItem> {
    const res = await apiClient.post<InventoryItem>('/inventory/consume', payload);
    return res.data;
  },

  async adjustStock(payload: StockAdjustRequest): Promise<InventoryItem> {
    const res = await apiClient.post<InventoryItem>('/inventory/adjust', payload);
    return res.data;
  },

  // Audit Ledger
  async getTransactions(itemId?: string, limit: number = 100): Promise<InventoryTransaction[]> {
    const params: Record<string, any> = { limit };
    if (itemId) params.item_id = itemId;
    const res = await apiClient.get<{ total: number; transactions: InventoryTransaction[] }>(
      '/inventory/transactions/ledger',
      { params }
    );
    return res.data.transactions;
  },

  // Tasks & Calendar Integration
  async getTasks(status?: string, cropType?: string): Promise<FarmActivityTask[]> {
    const params: Record<string, string> = {};
    if (status && status !== 'ALL') params.status = status;
    if (cropType && cropType.trim() !== '') params.crop_type = cropType.trim();
    const res = await apiClient.get<{ total: number; tasks: FarmActivityTask[] }>(
      '/inventory/tasks/schedule',
      { params }
    );
    return res.data.tasks;
  },

  async createTask(payload: FarmActivityTaskCreate): Promise<FarmActivityTask> {
    const res = await apiClient.post<FarmActivityTask>('/inventory/tasks/schedule', payload);
    return res.data;
  },

  async completeTask(taskId: string, confirmedQuantity?: number, notes?: string): Promise<FarmActivityTask> {
    const res = await apiClient.post<FarmActivityTask>(`/inventory/tasks/${taskId}/complete`, {
      confirmed_quantity: confirmedQuantity,
      notes,
    });
    return res.data;
  },

  async cancelTask(taskId: string, reason?: string): Promise<FarmActivityTask> {
    const res = await apiClient.post<FarmActivityTask>(`/inventory/tasks/${taskId}/cancel`, {
      reason,
    });
    return res.data;
  },

  // Digital Twin Live Assessment
  async getDigitalTwinAssessment(): Promise<DigitalTwinInventoryAssessment> {
    const res = await apiClient.get<DigitalTwinInventoryAssessment>('/inventory/digital-twin/assessment');
    return res.data;
  },
};
