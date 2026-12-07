export interface GeoJsonPolygon {
  type: 'Polygon';
  coordinates: number[][][];
}

export interface BoundaryMetadata {
  field_id: string;
  farm_id: string;
  field_name: string;
  has_confirmed_boundary: boolean;
  boundary_geojson?: GeoJsonPolygon | null;
  boundary_hash?: string | null;
  boundary_label?: string | null;
  area_sqm?: number | null;
  area_acres?: number | null;
  centroid?: { lon: number; lat: number } | null;
  bbox?: number[] | null;
}

export interface FieldObservationItem {
  id: string;
  patch_id?: string | null;
  scan_id: string;
  field_id: string;
  note: string;
  photo_url?: string | null;
  has_photo: boolean;
  observed_at: string;
  created_at: string;
}

export interface SatellitePatchItem {
  id: string;
  scan_id: string;
  field_id: string;
  patch_index: number;
  label: string;
  geometry_geojson: GeoJsonPolygon;
  centroid_lat: number;
  centroid_lon: number;
  pixel_count: number;
  area_sqm: number;
  mean_ndvi_previous: number;
  mean_ndvi_latest: number;
  mean_ndvi_drop: number;
  max_ndvi_drop: number;
  severity: 'MODERATE' | 'HIGH' | string;
  prompt_message: string;
  observations: FieldObservationItem[];
}

export interface SatelliteThresholds {
  lookback_days: number;
  max_scene_cloud_pct: number;
  min_usable_coverage_pct: number;
  min_usable_pixels: number;
  ndvi_drop_threshold: number;
  min_baseline_ndvi: number;
  min_patch_pixels: number;
  max_patches: number;
  resolution_m: number;
  min_capture_gap_days: number;
}

export interface SatelliteScanRecord {
  id: string;
  field_id: string;
  farm_id: string;
  boundary_hash: string;
  boundary_geojson: GeoJsonPolygon;
  status: string;
  status_message?: string | null;
  latest_capture_id?: string | null;
  latest_capture_date?: string | null;
  latest_cloud_cover_pct?: number | null;
  previous_capture_id?: string | null;
  previous_capture_date?: string | null;
  previous_cloud_cover_pct?: number | null;
  usable_pixel_count: number;
  total_field_pixel_count: number;
  usable_coverage_pct: number;
  mean_ndvi_latest?: number | null;
  mean_ndvi_previous?: number | null;
  mean_ndvi_delta?: number | null;
  thresholds_used?: SatelliteThresholds | null;
  grid_metadata?: {
    bbox: number[];
    width: number;
    height: number;
    width_m: number;
    height_m: number;
    pixel_area_sqm: number;
    effective_resolution_m: number;
    capture_coverage?: {
      previous_usable_coverage_pct?: number;
      latest_usable_coverage_pct?: number;
      joint_usable_coverage_pct?: number;
    };
  } | null;
  is_cached_result: boolean;
  provider_name: string;
  patches: SatellitePatchItem[];
  observations: FieldObservationItem[];
  created_at: string;
}

export interface FieldSatelliteOverview {
  field_id: string;
  farm_id: string;
  field_name: string;
  farm_name: string;
  farm_latitude?: number | null;
  farm_longitude?: number | null;
  has_confirmed_boundary: boolean;
  boundary?: BoundaryMetadata | null;
  requires_fresh_scan: boolean;
  last_successful_scan?: SatelliteScanRecord | null;
  latest_attempt?: SatelliteScanRecord | null;
  default_thresholds: SatelliteThresholds;
  copernicus_configured: boolean;
}

export type ScanOutcomeType =
  | 'COMPLETED'
  | 'NO_PATCHES_FLAGGED'
  | 'CACHED_HIT'
  | 'INADEQUATE_CLEAR_IMAGERY'
  | 'INSUFFICIENT_USABLE_PIXELS'
  | 'PROVIDER_ERROR';

export interface RunScanOutcome {
  outcome: ScanOutcomeType;
  message: string;
  scan?: SatelliteScanRecord | null;
  last_successful_scan?: SatelliteScanRecord | null;
}
