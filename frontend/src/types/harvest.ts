// --------------------------------------------------------------------------
// Harvest & Post-Harvest TypeScript Interfaces
// --------------------------------------------------------------------------

export interface HarvestBatch {
  id: string;
  farm_id?: string | null;
  lot_code: string;
  crop_name: string;
  crop_variety: string;
  field_plot: string;
  harvest_date: string;
  expected_quantity: number;
  actual_quantity: number;
  unit: string;
  quality_rating: 'Excellent' | 'Good' | 'Fair' | 'Poor' | string;
  grade: 'Grade A' | 'Grade B' | 'Grade C' | string;
  moisture_content: number;
  status: 'HARVESTED' | 'PROCESSING' | 'STORED' | 'DISPATCHED' | string;
  notes?: string | null;
  created_at?: string | null;
  // Analytical computed metrics
  yield_variance: number;
  yield_efficiency_pct: number;
  total_stored_quantity: number;
  total_loss_quantity: number;
  loss_percentage: number;
}

export interface HarvestBatchCreatePayload {
  lot_code?: string;
  crop_name: string;
  crop_variety: string;
  field_plot: string;
  harvest_date?: string;
  expected_quantity: number;
  actual_quantity: number;
  unit?: string;
  quality_rating?: string;
  grade?: string;
  moisture_content?: number;
  status?: string;
  notes?: string;
}

export interface ProcessingRecord {
  id: string;
  batch_id: string;
  lot_code?: string | null;
  crop_name?: string | null;
  activity_type: 'CLEANING' | 'SORTING_GRADING' | 'PACKAGING' | 'DRYING' | string;
  activity_date: string;
  input_quantity: number;
  output_quantity: number;
  waste_quantity: number;
  packaging_type?: string | null;
  units_packed: number;
  operator_name: string;
  notes?: string | null;
  created_at?: string | null;
}

export interface ProcessingCreatePayload {
  batch_id: string;
  activity_type: string;
  activity_date?: string;
  input_quantity: number;
  output_quantity: number;
  waste_quantity?: number;
  packaging_type?: string;
  units_packed?: number;
  operator_name: string;
  notes?: string;
}

export interface StorageRecord {
  id: string;
  batch_id: string;
  lot_code?: string | null;
  crop_name?: string | null;
  facility_name: string;
  facility_type: 'ON_FARM' | 'WAREHOUSE' | 'COLD_STORAGE' | 'SILO' | string;
  storage_location: string;
  stored_quantity: number;
  current_quantity: number;
  storage_date: string;
  temperature_c?: number | null;
  humidity_pct?: number | null;
  status: 'STORED' | 'PARTIALLY_DISPATCHED' | 'FULLY_DISPATCHED' | string;
  notes?: string | null;
  created_at?: string | null;
}

export interface StorageCreatePayload {
  batch_id: string;
  facility_name: string;
  facility_type?: string;
  storage_location: string;
  stored_quantity: number;
  storage_date?: string;
  temperature_c?: number;
  humidity_pct?: number;
  notes?: string;
}

export interface StorageDispatchPayload {
  dispatched_quantity: number;
  notes?: string;
}

export interface CropMovementRecord {
  id: string;
  batch_id: string;
  lot_code?: string | null;
  crop_name?: string | null;
  movement_type: 'INTAKE' | 'TRANSFER' | 'DISPATCH' | 'DISCARD' | string;
  movement_date: string;
  source_location: string;
  destination_location: string;
  quantity: number;
  unit: string;
  vehicle_transport_id?: string | null;
  transporter_contact?: string | null;
  notes?: string | null;
  created_at?: string | null;
}

export interface MovementCreatePayload {
  batch_id: string;
  movement_type: string;
  movement_date?: string;
  source_location: string;
  destination_location: string;
  quantity: number;
  unit?: string;
  vehicle_transport_id?: string;
  transporter_contact?: string;
  notes?: string;
}

export interface PostHarvestLoss {
  id: string;
  batch_id: string;
  lot_code?: string | null;
  crop_name?: string | null;
  loss_stage: 'HARVESTING' | 'CLEANING_SORTING' | 'STORAGE' | 'TRANSIT' | string;
  loss_quantity: number;
  unit: string;
  loss_reason: string;
  recorded_date: string;
  preventive_measure?: string | null;
  loss_pct_of_batch?: number;
  created_at?: string | null;
}

export interface LossCreatePayload {
  batch_id: string;
  loss_stage: string;
  loss_quantity: number;
  unit?: string;
  loss_reason: string;
  recorded_date?: string;
  preventive_measure?: string;
}

export interface CropHarvestSummaryItem {
  crop_name: string;
  batches_count: number;
  total_harvested: number;
  total_stored: number;
  total_lost: number;
  loss_pct: number;
  unit: string;
}

export interface HarvestDashboardSummary {
  total_harvested_quintals: number;
  total_expected_quintals: number;
  yield_achievement_pct: number;
  total_stored_quintals: number;
  total_dispatched_quintals: number;
  total_lost_quintals: number;
  overall_loss_percentage: number;
  total_active_batches: number;
  total_storage_facilities: number;
  grade_distribution: Record<string, number>;
  crop_harvest_summary: CropHarvestSummaryItem[];
}

export interface HarvestReportResponse {
  generated_at: string;
  total_batches: number;
  total_harvested_quintals: number;
  total_stored_quintals: number;
  total_lost_quintals: number;
  overall_loss_percentage: number;
  crop_breakdown: CropHarvestSummaryItem[];
  loss_by_stage: Record<string, number>;
  grade_breakdown: Record<string, number>;
}
