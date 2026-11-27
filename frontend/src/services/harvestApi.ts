import { apiClient } from './api';
import {
  HarvestBatch,
  HarvestBatchCreatePayload,
  ProcessingRecord,
  ProcessingCreatePayload,
  StorageRecord,
  StorageCreatePayload,
  StorageDispatchPayload,
  CropMovementRecord,
  MovementCreatePayload,
  PostHarvestLoss,
  LossCreatePayload,
  HarvestDashboardSummary,
  HarvestReportResponse,
} from '../types/harvest';

const B1_ID = '33330000-1111-2222-3333-444455556661';
const B2_ID = '33330000-1111-2222-3333-444455556662';
const B3_ID = '33330000-1111-2222-3333-444455556663';
const B4_ID = '33330000-1111-2222-3333-444455556664';

const TODAY_STR = new Date().toISOString().split('T')[0];

const FALLBACK_BATCHES: HarvestBatch[] = [
  {
    id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    crop_variety: 'Hybrid Pioneer 3396',
    field_plot: 'North Plot - 3.0 ac',
    harvest_date: '2026-11-21',
    expected_quantity: 58.0,
    actual_quantity: 62.5,
    unit: 'Quintals',
    quality_rating: 'Excellent',
    grade: 'Grade A',
    moisture_content: 12.2,
    status: 'STORED',
    notes: 'Harvested at peak physiological maturity. Golden yellow grain texture.',
    created_at: '2026-11-21T10:00:00Z',
    yield_variance: 4.5,
    yield_efficiency_pct: 107.8,
    total_stored_quantity: 61.2,
    total_loss_quantity: 1.5,
    loss_percentage: 2.4,
  },
  {
    id: B2_ID,
    lot_code: 'LOT-SB-2026-002',
    crop_name: 'Soybean',
    crop_variety: 'JS 335 (Yellow)',
    field_plot: 'East Field - 2.5 ac',
    harvest_date: '2026-11-23',
    expected_quantity: 22.0,
    actual_quantity: 20.8,
    unit: 'Quintals',
    quality_rating: 'Good',
    grade: 'Grade A',
    moisture_content: 11.5,
    status: 'STORED',
    notes: 'Clean pods, low pod-shattering during combine operation.',
    created_at: '2026-11-23T11:30:00Z',
    yield_variance: -1.2,
    yield_efficiency_pct: 94.5,
    total_stored_quantity: 20.0,
    total_loss_quantity: 0.8,
    loss_percentage: 3.8,
  },
  {
    id: B3_ID,
    lot_code: 'LOT-TM-2026-003',
    crop_name: 'Tomato',
    crop_variety: 'Abhinav F1 Hybrid',
    field_plot: 'South Plot - 1.5 ac',
    harvest_date: '2026-11-25',
    expected_quantity: 140.0,
    actual_quantity: 135.0,
    unit: 'Quintals',
    quality_rating: 'Good',
    grade: 'Grade B',
    moisture_content: 88.0,
    status: 'PROCESSING',
    notes: 'Hand-picked in early morning. Crates washed and sorted for market dispatch.',
    created_at: '2026-11-25T08:15:00Z',
    yield_variance: -5.0,
    yield_efficiency_pct: 96.4,
    total_stored_quantity: 0.0,
    total_loss_quantity: 15.0,
    loss_percentage: 11.1,
  },
  {
    id: B4_ID,
    lot_code: 'LOT-ON-2026-004',
    crop_name: 'Onion',
    crop_variety: 'Nashik Red Fursungi',
    field_plot: 'North-East Block - 1.5 ac',
    harvest_date: TODAY_STR,
    expected_quantity: 85.0,
    actual_quantity: 88.0,
    unit: 'Quintals',
    quality_rating: 'Excellent',
    grade: 'Grade A',
    moisture_content: 14.0,
    status: 'HARVESTED',
    notes: 'Bulbs well cured in field windrows, neck tightness confirmed.',
    created_at: '2026-11-27T09:45:00Z',
    yield_variance: 3.0,
    yield_efficiency_pct: 103.5,
    total_stored_quantity: 0.0,
    total_loss_quantity: 0.0,
    loss_percentage: 0.0,
  },
];

const FALLBACK_PROCESSINGS: ProcessingRecord[] = [
  {
    id: 'pr-1',
    batch_id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    activity_type: 'CLEANING',
    activity_date: '2026-11-21',
    input_quantity: 62.5,
    output_quantity: 61.2,
    waste_quantity: 1.3,
    packaging_type: 'Jute Bags 50kg',
    units_packed: 122,
    operator_name: 'Kailash Jadhav & Team',
    notes: 'Winnower air-blast cleaning. Cob chaff and husk dust separated.',
    created_at: '2026-11-21T14:00:00Z',
  },
  {
    id: 'pr-2',
    batch_id: B3_ID,
    lot_code: 'LOT-TM-2026-003',
    crop_name: 'Tomato',
    activity_type: 'SORTING_GRADING',
    activity_date: '2026-11-25',
    input_quantity: 135.0,
    output_quantity: 120.0,
    waste_quantity: 15.0,
    packaging_type: 'Plastic Crates 20kg',
    units_packed: 600,
    operator_name: 'Sunita More & Sorters',
    notes: 'Grade A firm red 85 qtl, Grade B 35 qtl, culls/blemishes 15 qtl set aside.',
    created_at: '2026-11-25T12:30:00Z',
  },
];

const FALLBACK_STORAGES: StorageRecord[] = [
  {
    id: 'st-1',
    batch_id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    facility_name: 'On-Farm Aerated Silo 1',
    facility_type: 'SILO',
    storage_location: 'Bin B-02 (Central Core)',
    stored_quantity: 61.2,
    current_quantity: 61.2,
    storage_date: '2026-11-21',
    temperature_c: 18.5,
    humidity_pct: 58.0,
    status: 'STORED',
    notes: 'Aeration blower cycling automatically based on ambient relative humidity.',
    created_at: '2026-11-21T16:00:00Z',
  },
  {
    id: 'st-2',
    batch_id: B2_ID,
    lot_code: 'LOT-SB-2026-002',
    crop_name: 'Soybean',
    facility_name: 'Central APMC Godown 3',
    facility_type: 'WAREHOUSE',
    storage_location: 'Stack Bay 4, Row 12',
    stored_quantity: 20.0,
    current_quantity: 20.0,
    storage_date: '2026-11-23',
    temperature_c: 22.0,
    humidity_pct: 62.0,
    status: 'STORED',
    notes: 'Stored in double-stitched gunny sacks on elevated timber pallets.',
    created_at: '2026-11-23T15:00:00Z',
  },
];

const FALLBACK_MOVEMENTS: CropMovementRecord[] = [
  {
    id: 'mv-1',
    batch_id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    movement_type: 'INTAKE',
    movement_date: '2026-11-21',
    source_location: 'North Plot - 3.0 ac',
    destination_location: 'Farm Primary Yard Floor',
    quantity: 62.5,
    unit: 'Quintals',
    vehicle_transport_id: 'Tractor Trolley MH-15-AB-4021',
    transporter_contact: 'Pandurang Shinde',
    notes: 'Direct haul from field combine harvester.',
    created_at: '2026-11-21T11:00:00Z',
  },
  {
    id: 'mv-2',
    batch_id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    movement_type: 'TRANSFER',
    movement_date: '2026-11-21',
    source_location: 'Farm Primary Yard Floor',
    destination_location: 'On-Farm Aerated Silo 1 (Bin B-02)',
    quantity: 61.2,
    unit: 'Quintals',
    vehicle_transport_id: 'Grain Auger Conveyor 1',
    transporter_contact: 'Yard Crew',
    notes: 'Moved into vertical aeration silo after winnowing.',
    created_at: '2026-11-21T16:15:00Z',
  },
  {
    id: 'mv-3',
    batch_id: B2_ID,
    lot_code: 'LOT-SB-2026-002',
    crop_name: 'Soybean',
    movement_type: 'INTAKE',
    movement_date: '2026-11-23',
    source_location: 'East Field - 2.5 ac',
    destination_location: 'Central APMC Godown 3',
    quantity: 20.8,
    unit: 'Quintals',
    vehicle_transport_id: 'Mini Truck MH-15-GH-8812',
    transporter_contact: 'Sunil Shinde (9822339900)',
    notes: 'Dispatched directly from field edge to licensed warehouse.',
    created_at: '2026-11-23T14:30:00Z',
  },
];

const FALLBACK_LOSSES: PostHarvestLoss[] = [
  {
    id: 'ls-1',
    batch_id: B1_ID,
    lot_code: 'LOT-MZ-2026-001',
    crop_name: 'Maize',
    loss_stage: 'HARVESTING',
    loss_quantity: 1.5,
    unit: 'Quintals',
    loss_reason: 'Mechanical shattering at cutter bar due to dry crop stalks',
    recorded_date: '2026-11-21',
    preventive_measure: 'Adjusted combine reel speed and ground travel speed for morning harvesting.',
    loss_pct_of_batch: 2.4,
    created_at: '2026-11-21T17:00:00Z',
  },
  {
    id: 'ls-2',
    batch_id: B3_ID,
    lot_code: 'LOT-TM-2026-003',
    crop_name: 'Tomato',
    loss_stage: 'CLEANING_SORTING',
    loss_quantity: 15.0,
    unit: 'Quintals',
    loss_reason: 'Sunscald and secondary fruit-borer blemishes during sorting',
    recorded_date: '2026-11-25',
    preventive_measure: 'Advance pick timing before 10 AM; shade mesh applied across harvesting crates.',
    loss_pct_of_batch: 11.1,
    created_at: '2026-11-25T13:00:00Z',
  },
  {
    id: 'ls-3',
    batch_id: B2_ID,
    lot_code: 'LOT-SB-2026-002',
    crop_name: 'Soybean',
    loss_stage: 'STORAGE',
    loss_quantity: 0.8,
    unit: 'Quintals',
    loss_reason: 'Natural moisture evaporation & shrinkage during aerated curing',
    recorded_date: TODAY_STR,
    preventive_measure: 'Calibrate relative humidity controller to maintain 65% equilibrium.',
    loss_pct_of_batch: 3.8,
    created_at: '2026-11-27T09:00:00Z',
  },
];

export const harvestApi = {
  /**
   * Get high-level Harvest & Post-Harvest KPIs
   */
  async getDashboard(): Promise<HarvestDashboardSummary> {
    try {
      const res = await apiClient.get<HarvestDashboardSummary>('/harvest/dashboard');
      return res.data;
    } catch {
      const totHarvested = FALLBACK_BATCHES.reduce((s, b) => s + b.actual_quantity, 0);
      const totExpected = FALLBACK_BATCHES.reduce((s, b) => s + b.expected_quantity, 0);
      const totStored = FALLBACK_STORAGES.reduce((s, st) => s + st.current_quantity, 0);
      const totLost = FALLBACK_LOSSES.reduce((s, l) => s + l.loss_quantity, 0);
      const lossPct = totHarvested > 0 ? (totLost / totHarvested) * 100 : 0;

      return {
        total_harvested_quintals: Math.round(totHarvested * 10) / 10,
        total_expected_quintals: Math.round(totExpected * 10) / 10,
        yield_achievement_pct: Math.round((totHarvested / totExpected) * 1000) / 10,
        total_stored_quintals: Math.round(totStored * 10) / 10,
        total_dispatched_quintals: Math.max(0, Math.round((totHarvested - totStored - totLost) * 10) / 10),
        total_lost_quintals: Math.round(totLost * 10) / 10,
        overall_loss_percentage: Math.round(lossPct * 10) / 10,
        total_active_batches: FALLBACK_BATCHES.length,
        total_storage_facilities: 2,
        grade_distribution: {
          'Grade A': 171.3,
          'Grade B': 135.0,
          'Grade C': 0.0,
        },
        crop_harvest_summary: [
          {
            crop_name: 'Maize',
            batches_count: 1,
            total_harvested: 62.5,
            total_stored: 61.2,
            total_lost: 1.5,
            loss_pct: 2.4,
            unit: 'Quintals',
          },
          {
            crop_name: 'Soybean',
            batches_count: 1,
            total_harvested: 20.8,
            total_stored: 20.0,
            total_lost: 0.8,
            loss_pct: 3.8,
            unit: 'Quintals',
          },
          {
            crop_name: 'Tomato',
            batches_count: 1,
            total_harvested: 135.0,
            total_stored: 0.0,
            total_lost: 15.0,
            loss_pct: 11.1,
            unit: 'Quintals',
          },
          {
            crop_name: 'Onion',
            batches_count: 1,
            total_harvested: 88.0,
            total_stored: 0.0,
            total_lost: 0.0,
            loss_pct: 0.0,
            unit: 'Quintals',
          },
        ],
      };
    }
  },

  /**
   * List harvest batches with optional filters
   */
  async listBatches(params?: {
    crop_name?: string;
    grade?: string;
    status?: string;
    search?: string;
  }): Promise<HarvestBatch[]> {
    try {
      const res = await apiClient.get<HarvestBatch[]>('/harvest/batches', { params });
      return res.data;
    } catch {
      let list = [...FALLBACK_BATCHES];
      if (params?.crop_name && params.crop_name !== 'ALL') {
        list = list.filter((b) => b.crop_name.toLowerCase() === params.crop_name?.toLowerCase());
      }
      if (params?.grade && params.grade !== 'ALL') {
        list = list.filter((b) => b.grade === params.grade);
      }
      if (params?.status && params.status !== 'ALL') {
        list = list.filter((b) => b.status === params.status);
      }
      if (params?.search) {
        const s = params.search.toLowerCase();
        list = list.filter(
          (b) =>
            b.lot_code.toLowerCase().includes(s) ||
            b.crop_name.toLowerCase().includes(s) ||
            b.crop_variety.toLowerCase().includes(s) ||
            b.field_plot.toLowerCase().includes(s)
        );
      }
      return list;
    }
  },

  /**
   * Create a new harvest batch
   */
  async createBatch(payload: HarvestBatchCreatePayload): Promise<HarvestBatch> {
    try {
      const res = await apiClient.post<HarvestBatch>('/harvest/batches', payload);
      return res.data;
    } catch {
      const prefix = payload.crop_name.slice(0, 2).toUpperCase() || 'CR';
      const seq = FALLBACK_BATCHES.length + 1;
      const lot = payload.lot_code || `LOT-${prefix}-2026-${String(seq).padStart(3, '0')}`;
      const actual = Number(payload.actual_quantity);
      const expected = Number(payload.expected_quantity);
      const variance = Math.round((actual - expected) * 10) / 10;
      const eff = expected > 0 ? Math.round((actual / expected) * 1000) / 10 : 100;

      const newB: HarvestBatch = {
        id: `batch-${Date.now()}`,
        lot_code: lot,
        crop_name: payload.crop_name,
        crop_variety: payload.crop_variety,
        field_plot: payload.field_plot,
        harvest_date: payload.harvest_date || TODAY_STR,
        expected_quantity: expected,
        actual_quantity: actual,
        unit: payload.unit || 'Quintals',
        quality_rating: payload.quality_rating || 'Good',
        grade: payload.grade || 'Grade A',
        moisture_content: Number(payload.moisture_content || 12.0),
        status: payload.status || 'HARVESTED',
        notes: payload.notes || null,
        created_at: new Date().toISOString(),
        yield_variance: variance,
        yield_efficiency_pct: eff,
        total_stored_quantity: 0,
        total_loss_quantity: 0,
        loss_percentage: 0,
      };
      FALLBACK_BATCHES.unshift(newB);
      return newB;
    }
  },

  /**
   * Get single batch details
   */
  async getBatch(batchId: string): Promise<HarvestBatch> {
    try {
      const res = await apiClient.get<HarvestBatch>(`/harvest/batches/${batchId}`);
      return res.data;
    } catch {
      const found = FALLBACK_BATCHES.find((b) => b.id === batchId);
      if (found) return found;
      return FALLBACK_BATCHES[0];
    }
  },

  /**
   * Update harvest batch
   */
  async updateBatch(batchId: string, payload: Partial<HarvestBatchCreatePayload>): Promise<HarvestBatch> {
    try {
      const res = await apiClient.put<HarvestBatch>(`/harvest/batches/${batchId}`, payload);
      return res.data;
    } catch {
      const idx = FALLBACK_BATCHES.findIndex((b) => b.id === batchId);
      if (idx !== -1) {
        FALLBACK_BATCHES[idx] = { ...FALLBACK_BATCHES[idx], ...payload };
        return FALLBACK_BATCHES[idx];
      }
      return FALLBACK_BATCHES[0];
    }
  },

  /**
   * Delete batch
   */
  async deleteBatch(batchId: string): Promise<void> {
    try {
      await apiClient.delete(`/harvest/batches/${batchId}`);
    } catch {
      const idx = FALLBACK_BATCHES.findIndex((b) => b.id === batchId);
      if (idx !== -1) {
        FALLBACK_BATCHES.splice(idx, 1);
      }
    }
  },

  /**
   * List processing / cleaning / grading / packaging records
   */
  async listProcessings(batchId?: string): Promise<ProcessingRecord[]> {
    try {
      const res = await apiClient.get<ProcessingRecord[]>('/harvest/processings', {
        params: { batch_id: batchId },
      });
      return res.data;
    } catch {
      if (batchId) {
        return FALLBACK_PROCESSINGS.filter((p) => p.batch_id === batchId);
      }
      return FALLBACK_PROCESSINGS;
    }
  },

  /**
   * Record a processing operation
   */
  async createProcessing(payload: ProcessingCreatePayload): Promise<ProcessingRecord> {
    try {
      const res = await apiClient.post<ProcessingRecord>('/harvest/processings', payload);
      return res.data;
    } catch {
      const b = FALLBACK_BATCHES.find((item) => item.id === payload.batch_id);
      const newP: ProcessingRecord = {
        id: `pr-${Date.now()}`,
        batch_id: payload.batch_id,
        lot_code: b?.lot_code,
        crop_name: b?.crop_name,
        activity_type: payload.activity_type,
        activity_date: payload.activity_date || TODAY_STR,
        input_quantity: Number(payload.input_quantity),
        output_quantity: Number(payload.output_quantity),
        waste_quantity: Number(payload.waste_quantity || 0),
        packaging_type: payload.packaging_type,
        units_packed: Number(payload.units_packed || 0),
        operator_name: payload.operator_name,
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_PROCESSINGS.unshift(newP);
      return newP;
    }
  },

  /**
   * List storages
   */
  async listStorages(batchId?: string): Promise<StorageRecord[]> {
    try {
      const res = await apiClient.get<StorageRecord[]>('/harvest/storages', {
        params: { batch_id: batchId },
      });
      return res.data;
    } catch {
      if (batchId) {
        return FALLBACK_STORAGES.filter((s) => s.batch_id === batchId);
      }
      return FALLBACK_STORAGES;
    }
  },

  /**
   * Record storage intake
   */
  async createStorage(payload: StorageCreatePayload): Promise<StorageRecord> {
    try {
      const res = await apiClient.post<StorageRecord>('/harvest/storages', payload);
      return res.data;
    } catch {
      const b = FALLBACK_BATCHES.find((item) => item.id === payload.batch_id);
      const qty = Number(payload.stored_quantity);
      const newS: StorageRecord = {
        id: `st-${Date.now()}`,
        batch_id: payload.batch_id,
        lot_code: b?.lot_code,
        crop_name: b?.crop_name,
        facility_name: payload.facility_name,
        facility_type: payload.facility_type || 'WAREHOUSE',
        storage_location: payload.storage_location,
        stored_quantity: qty,
        current_quantity: qty,
        storage_date: payload.storage_date || TODAY_STR,
        temperature_c: payload.temperature_c ?? null,
        humidity_pct: payload.humidity_pct ?? null,
        status: 'STORED',
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_STORAGES.unshift(newS);
      return newS;
    }
  },

  /**
   * Dispatch quantity from storage
   */
  async dispatchStorage(storageId: string, payload: StorageDispatchPayload): Promise<StorageRecord> {
    try {
      const res = await apiClient.put<StorageRecord>(`/harvest/storages/${storageId}/dispatch`, payload);
      return res.data;
    } catch {
      const item = FALLBACK_STORAGES.find((s) => s.id === storageId);
      if (item) {
        const remaining = Math.max(0, item.current_quantity - Number(payload.dispatched_quantity));
        item.current_quantity = remaining;
        item.status = remaining === 0 ? 'FULLY_DISPATCHED' : 'PARTIALLY_DISPATCHED';
        return item;
      }
      return FALLBACK_STORAGES[0];
    }
  },

  /**
   * List crop movement and storage history
   */
  async listMovements(batchId?: string): Promise<CropMovementRecord[]> {
    try {
      const res = await apiClient.get<CropMovementRecord[]>('/harvest/movements', {
        params: { batch_id: batchId },
      });
      return res.data;
    } catch {
      if (batchId) {
        return FALLBACK_MOVEMENTS.filter((m) => m.batch_id === batchId);
      }
      return FALLBACK_MOVEMENTS;
    }
  },

  /**
   * Log a crop movement
   */
  async createMovement(payload: MovementCreatePayload): Promise<CropMovementRecord> {
    try {
      const res = await apiClient.post<CropMovementRecord>('/harvest/movements', payload);
      return res.data;
    } catch {
      const b = FALLBACK_BATCHES.find((item) => item.id === payload.batch_id);
      const newM: CropMovementRecord = {
        id: `mv-${Date.now()}`,
        batch_id: payload.batch_id,
        lot_code: b?.lot_code,
        crop_name: b?.crop_name,
        movement_type: payload.movement_type,
        movement_date: payload.movement_date || TODAY_STR,
        source_location: payload.source_location,
        destination_location: payload.destination_location,
        quantity: Number(payload.quantity),
        unit: payload.unit || 'Quintals',
        vehicle_transport_id: payload.vehicle_transport_id,
        transporter_contact: payload.transporter_contact,
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_MOVEMENTS.unshift(newM);
      return newM;
    }
  },

  /**
   * List post-harvest losses
   */
  async listLosses(params?: { batch_id?: string; stage?: string }): Promise<PostHarvestLoss[]> {
    try {
      const res = await apiClient.get<PostHarvestLoss[]>('/harvest/losses', { params });
      return res.data;
    } catch {
      let list = [...FALLBACK_LOSSES];
      if (params?.batch_id) {
        list = list.filter((l) => l.batch_id === params.batch_id);
      }
      if (params?.stage && params.stage !== 'ALL') {
        list = list.filter((l) => l.loss_stage === params.stage);
      }
      return list;
    }
  },

  /**
   * Record a post-harvest loss
   */
  async recordLoss(payload: LossCreatePayload): Promise<PostHarvestLoss> {
    try {
      const res = await apiClient.post<PostHarvestLoss>('/harvest/losses', payload);
      return res.data;
    } catch {
      const b = FALLBACK_BATCHES.find((item) => item.id === payload.batch_id);
      const lossQty = Number(payload.loss_quantity);
      const batchActual = b ? b.actual_quantity : 1;
      const lossPct = Math.round((lossQty / batchActual) * 1000) / 10;

      const newL: PostHarvestLoss = {
        id: `ls-${Date.now()}`,
        batch_id: payload.batch_id,
        lot_code: b?.lot_code,
        crop_name: b?.crop_name,
        loss_stage: payload.loss_stage,
        loss_quantity: lossQty,
        unit: payload.unit || 'Quintals',
        loss_reason: payload.loss_reason,
        recorded_date: payload.recorded_date || TODAY_STR,
        preventive_measure: payload.preventive_measure,
        loss_pct_of_batch: lossPct,
        created_at: new Date().toISOString(),
      };
      FALLBACK_LOSSES.unshift(newL);
      return newL;
    }
  },

  /**
   * Get harvest and post-harvest audit reports
   */
  async getReports(): Promise<HarvestReportResponse> {
    try {
      const res = await apiClient.get<HarvestReportResponse>('/harvest/reports');
      return res.data;
    } catch {
      return {
        generated_at: new Date().toISOString(),
        total_batches: FALLBACK_BATCHES.length,
        total_harvested_quintals: 306.3,
        total_stored_quintals: 81.2,
        total_lost_quintals: 17.3,
        overall_loss_percentage: 5.6,
        crop_breakdown: [
          { crop_name: 'Maize', batches_count: 1, total_harvested: 62.5, total_stored: 61.2, total_lost: 1.5, loss_pct: 2.4, unit: 'Quintals' },
          { crop_name: 'Soybean', batches_count: 1, total_harvested: 20.8, total_stored: 20.0, total_lost: 0.8, loss_pct: 3.8, unit: 'Quintals' },
          { crop_name: 'Tomato', batches_count: 1, total_harvested: 135.0, total_stored: 0.0, total_lost: 15.0, loss_pct: 11.1, unit: 'Quintals' },
          { crop_name: 'Onion', batches_count: 1, total_harvested: 88.0, total_stored: 0.0, total_lost: 0.0, loss_pct: 0.0, unit: 'Quintals' },
        ],
        loss_by_stage: {
          HARVESTING: 1.5,
          CLEANING_SORTING: 15.0,
          STORAGE: 0.8,
          TRANSIT: 0.0,
        },
        grade_breakdown: {
          'Grade A': 171.3,
          'Grade B': 135.0,
          'Grade C': 0.0,
        },
      };
    }
  },
};
