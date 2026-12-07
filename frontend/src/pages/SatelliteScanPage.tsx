import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  Satellite,
  AlertCircle,
  CheckCircle2,
  Loader2,
  Calendar,
  Camera,
  SlidersHorizontal,
  MapPin,
  RefreshCw,
  Info,
  AlertTriangle,
  Plus,
  Image as ImageIcon,
  ClipboardCheck,
} from 'lucide-react';
import { farmApi, satelliteScanApi } from '../services/api';
import { StatusBadge } from '../components/ui/StatusBadge';
import { FieldMapCanvas } from '../modules/satellite-scan/FieldMapCanvas';
import {
  Farm,
  Plot,
  FieldSatelliteOverview,
  SatelliteScanRecord,
  SatellitePatchItem,
  FieldObservationItem,
  GeoJsonPolygon,
  ScanOutcomeType,
} from '../types';

function formatCaptureDate(iso?: string | null): string {
  if (!iso) return 'Unavailable';
  try {
    return new Date(iso).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
  } catch {
    return iso;
  }
}

function formatCaptureTimeUtc(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toISOString().slice(11, 19) + ' UTC';
  } catch {
    return '';
  }
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '';
  try {
    return new Date(iso).toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

const ObservationPhotoThumb: React.FC<{ observationId: string }> = ({ observationId }) => {
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    let generatedUrl: string | null = null;
    satelliteScanApi
      .fetchObservationPhotoBlobUrl(observationId)
      .then((url) => {
        if (active) {
          generatedUrl = url;
          setBlobUrl(url);
        } else {
          URL.revokeObjectURL(url);
        }
      })
      .catch(() => {
        if (active) setFailed(true);
      });

    return () => {
      active = false;
      if (generatedUrl) URL.revokeObjectURL(generatedUrl);
    };
  }, [observationId]);

  if (failed) {
    return (
      <div className="mt-2 text-[11px] text-slate-400 italic flex items-center gap-1">
        <ImageIcon className="w-3.5 h-3.5" /> Photo unavailable
      </div>
    );
  }

  if (!blobUrl) {
    return (
      <div className="mt-2 h-24 w-36 rounded-lg bg-slate-100 animate-pulse flex items-center justify-center text-[10px] text-slate-400">
        Loading photo...
      </div>
    );
  }

  return (
    <a href={blobUrl} target="_blank" rel="noreferrer" className="block mt-2 w-fit">
      <img
        src={blobUrl}
        alt="Field inspection observation"
        className="max-h-36 rounded-lg border border-slate-200 object-cover shadow-xs hover:opacity-95 transition-opacity"
      />
    </a>
  );
};

export const SatelliteScanPage: React.FC = () => {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [fields, setFields] = useState<Plot[]>([]);
  const [selectedFieldId, setSelectedFieldId] = useState<string>('');

  const [overview, setOverview] = useState<FieldSatelliteOverview | null>(null);
  const [activeScan, setActiveScan] = useState<SatelliteScanRecord | null>(null);
  const [selectedPatch, setSelectedPatch] = useState<SatellitePatchItem | null>(null);
  const [observations, setObservations] = useState<FieldObservationItem[]>([]);

  const [isLoadingFarms, setIsLoadingFarms] = useState(true);
  const [isLoadingField, setIsLoadingField] = useState(false);
  const [isSavingBoundary, setIsSavingBoundary] = useState(false);
  const [isScanning, setIsScanning] = useState(false);

  const [scanOutcomeBanner, setScanOutcomeBanner] = useState<{
    type: 'success' | 'info' | 'warning' | 'error';
    outcome?: ScanOutcomeType;
    text: string;
  } | null>(null);

  // Threshold settings UI
  const [showSettings, setShowSettings] = useState(false);
  const [lookbackDays, setLookbackDays] = useState<number>(90);
  const [maxCloudPct, setMaxCloudPct] = useState<number>(35);
  const [ndviDropThreshold, setNdviDropThreshold] = useState<number>(0.15);
  const [minPatchPixels, setMinPatchPixels] = useState<number>(3);

  // Observation form
  const [obsNote, setObsNote] = useState('');
  const [obsPhoto, setObsPhoto] = useState<File | null>(null);
  const [isSubmittingObs, setIsSubmittingObs] = useState(false);
  const [obsFeedback, setObsFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Load user's farms on mount
  useEffect(() => {
    let mounted = true;
    const loadFarms = async () => {
      setIsLoadingFarms(true);
      try {
        const list = await farmApi.getFarms();
        if (!mounted) return;
        setFarms(list);
        if (list.length > 0) {
          setSelectedFarmId(list[0].id);
        }
      } catch (err) {
        console.error('Failed to load farms for Satellite Scan:', err);
      } finally {
        if (mounted) setIsLoadingFarms(false);
      }
    };
    loadFarms();
    return () => {
      mounted = false;
    };
  }, []);

  // Load plots whenever farm changes
  useEffect(() => {
    if (!selectedFarmId) {
      setFields([]);
      setSelectedFieldId('');
      return;
    }
    let mounted = true;
    const loadFields = async () => {
      try {
        const detail = await farmApi.getFarmById(selectedFarmId);
        const plotList =
          detail.plots && detail.plots.length > 0
            ? detail.plots
            : await farmApi.getPlots(selectedFarmId);
        if (!mounted) return;
        setFields(plotList);
        if (plotList.length > 0) {
          setSelectedFieldId(plotList[0].id);
        } else {
          setSelectedFieldId('');
          setOverview(null);
          setActiveScan(null);
          setSelectedPatch(null);
          setObservations([]);
        }
      } catch (err) {
        console.error('Failed to load farm fields:', err);
      }
    };
    loadFields();
    return () => {
      mounted = false;
    };
  }, [selectedFarmId]);

  // Load Satellite Overview + Cached Scan + Observations whenever field changes (ZERO Copernicus quota)
  const loadFieldOverview = useCallback(async (fieldId: string) => {
    if (!fieldId) return;
    setIsLoadingField(true);
    setScanOutcomeBanner(null);
    setObsFeedback(null);
    setSelectedPatch(null);

    try {
      const [ov, obsList] = await Promise.all([
        satelliteScanApi.getFieldOverview(fieldId),
        satelliteScanApi.listObservations(fieldId),
      ]);
      setOverview(ov);
      setObservations(obsList);

      if (ov.default_thresholds) {
        setLookbackDays(ov.default_thresholds.lookback_days);
        setMaxCloudPct(ov.default_thresholds.max_scene_cloud_pct);
        setNdviDropThreshold(ov.default_thresholds.ndvi_drop_threshold);
        setMinPatchPixels(ov.default_thresholds.min_patch_pixels);
      }

      const cachedScan = ov.last_successful_scan || null;
      setActiveScan(cachedScan);
      if (cachedScan && cachedScan.patches.length > 0) {
        setSelectedPatch(cachedScan.patches[0]);
      }

      if (ov.requires_fresh_scan) {
        setScanOutcomeBanner({
          type: 'info',
          text: 'Your field boundary was updated. Run a fresh Satellite Scan to compare captures for the new boundary.',
        });
      }
    } catch (err) {
      console.error('Failed to load satellite field overview:', err);
      setScanOutcomeBanner({
        type: 'error',
        text: 'Unable to load satellite scan overview for this field.',
      });
    } finally {
      setIsLoadingField(false);
    }
  }, []);

  useEffect(() => {
    if (selectedFieldId) {
      loadFieldOverview(selectedFieldId);
    }
  }, [selectedFieldId, loadFieldOverview]);

  const handleSaveBoundary = async (polygon: GeoJsonPolygon) => {
    if (!selectedFieldId) return;
    setIsSavingBoundary(true);
    setScanOutcomeBanner(null);
    try {
      const savedMeta = await satelliteScanApi.saveFieldBoundary(selectedFieldId, polygon);
      const previousHash = overview?.boundary?.boundary_hash;
      const hashChanged = previousHash !== savedMeta.boundary_hash;

      setOverview((prev) =>
        prev
          ? {
              ...prev,
              has_confirmed_boundary: true,
              boundary: savedMeta,
              requires_fresh_scan: hashChanged ? Boolean(prev.last_successful_scan) : prev.requires_fresh_scan,
              last_successful_scan: hashChanged ? null : prev.last_successful_scan,
            }
          : prev
      );

      if (hashChanged) {
        setActiveScan(null);
        setSelectedPatch(null);
        setScanOutcomeBanner({
          type: 'info',
          text: 'Field WGS84 boundary saved. Run a fresh Satellite Scan to check greenness across Sentinel-2 captures.',
        });
      } else {
        setScanOutcomeBanner({
          type: 'success',
          text: 'Field boundary confirmed.',
        });
      }
    } finally {
      setIsSavingBoundary(false);
    }
  };

  const handleRunScan = async (forceRefresh = false) => {
    if (!selectedFieldId) return;
    if (!overview?.has_confirmed_boundary) {
      setScanOutcomeBanner({
        type: 'warning',
        text: 'Please draw and save your real field boundary on the 2D map before running a Satellite Scan.',
      });
      return;
    }

    setIsScanning(true);
    setScanOutcomeBanner(null);

    try {
      const result = await satelliteScanApi.runScan(selectedFieldId, {
        force_refresh: forceRefresh,
        lookback_days: lookbackDays,
        max_scene_cloud_pct: maxCloudPct,
        ndvi_drop_threshold: ndviDropThreshold,
        min_patch_pixels: minPatchPixels,
      });

      const resultingScan = result.scan || result.last_successful_scan || null;
      if (resultingScan) {
        setActiveScan(resultingScan);
        setSelectedPatch(resultingScan.patches.length > 0 ? resultingScan.patches[0] : null);
      }

      if (result.outcome === 'COMPLETED') {
        setScanOutcomeBanner({
          type: 'success',
          outcome: result.outcome,
          text: result.message,
        });
      } else if (result.outcome === 'NO_PATCHES_FLAGGED') {
        setScanOutcomeBanner({
          type: 'success',
          outcome: result.outcome,
          text: result.message,
        });
      } else if (result.outcome === 'CACHED_HIT') {
        setScanOutcomeBanner({
          type: 'info',
          outcome: result.outcome,
          text: result.message,
        });
      } else if (
        result.outcome === 'INADEQUATE_CLEAR_IMAGERY' ||
        result.outcome === 'INSUFFICIENT_USABLE_PIXELS'
      ) {
        setScanOutcomeBanner({
          type: 'warning',
          outcome: result.outcome,
          text:
            result.message +
            (result.last_successful_scan
              ? ` Showing your last saved scan (${formatCaptureDate(
                  result.last_successful_scan.previous_capture_date
                )} vs ${formatCaptureDate(result.last_successful_scan.latest_capture_date)}).`
              : ''),
        });
      } else {
        setScanOutcomeBanner({
          type: 'error',
          outcome: result.outcome,
          text:
            result.message +
            (result.last_successful_scan
              ? ` Showing your last saved scan (${formatCaptureDate(
                  result.last_successful_scan.previous_capture_date
                )} vs ${formatCaptureDate(result.last_successful_scan.latest_capture_date)}).`
              : ''),
        });
      }
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setScanOutcomeBanner({
        type: 'error',
        outcome: 'PROVIDER_ERROR',
        text: errObj.response?.data?.detail || errObj.message || 'Satellite scan request failed.',
      });
    } finally {
      setIsScanning(false);
    }
  };

  const handleCreateObservation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFieldId || !activeScan) return;
    if (!obsNote.trim()) {
      setObsFeedback({ type: 'error', text: 'Please enter what you observed in the field.' });
      return;
    }

    setIsSubmittingObs(true);
    setObsFeedback(null);
    try {
      const created = await satelliteScanApi.createObservation(selectedFieldId, activeScan.id, {
        note: obsNote.trim(),
        patch_id: selectedPatch?.id || null,
        photo: obsPhoto,
      });
      setObservations((prev) => [created, ...prev]);
      setObsNote('');
      setObsPhoto(null);
      setObsFeedback({
        type: 'success',
        text: 'Inspection observation saved.',
      });
    } catch (err: unknown) {
      const errObj = err as { response?: { data?: { detail?: string } }; message?: string };
      setObsFeedback({
        type: 'error',
        text: errObj.response?.data?.detail || errObj.message || 'Failed to save observation.',
      });
    } finally {
      setIsSubmittingObs(false);
    }
  };

  return (
    <div className="space-y-6 pb-8">
      {/* Header Card */}
      <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-emerald-900 text-emerald-300 flex items-center justify-center shrink-0 shadow-sm">
              <Satellite className="w-6 h-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                  Satellite Scan
                </h1>
                <StatusBadge
                  status={overview?.copernicus_configured ? 'live' : 'disconnected'}
                  label={
                    overview?.copernicus_configured
                      ? 'Copernicus Sentinel-2 L2A Ready'
                      : 'Copernicus Keys Not Configured'
                  }
                />
                {overview?.boundary?.boundary_label && (
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-800 border border-amber-200">
                    {overview.boundary.boundary_label}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 mt-1 max-w-2xl">
                Compare greenness (NDVI) across two real Sentinel-2 captures for your exact WGS84
                field boundary and highlight spots that became less green to inspect first.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {farms.length > 0 && (
              <>
                <select
                  aria-label="Select Farm"
                  value={selectedFarmId}
                  onChange={(e) => setSelectedFarmId(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-emerald-600 outline-none"
                >
                  {farms.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name} ({f.total_acres} ac)
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Select Field"
                  value={selectedFieldId}
                  onChange={(e) => setSelectedFieldId(e.target.value)}
                  disabled={fields.length === 0}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-bold text-slate-800 focus:border-emerald-600 outline-none disabled:opacity-50"
                >
                  {fields.length === 0 ? (
                    <option value="">No fields in this farm</option>
                  ) : (
                    fields.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.area_acres} ac)
                      </option>
                    ))
                  )}
                </select>
              </>
            )}

            <button
              type="button"
              onClick={() => setShowSettings((s) => !s)}
              className="px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 flex items-center gap-1.5"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>Thresholds</span>
            </button>

            <button
              type="button"
              onClick={() => handleRunScan(false)}
              disabled={isScanning || !selectedFieldId || !overview?.has_confirmed_boundary}
              className="px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white text-xs font-bold flex items-center gap-2 shadow-sm transition-colors"
            >
              {isScanning ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Scanning Sentinel-2...</span>
                </>
              ) : (
                <>
                  <RefreshCw className="w-4 h-4" />
                  <span>Run Satellite Scan</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Configurable Scan Thresholds Drawer */}
        {showSettings && (
          <div className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Lookback Window (days)
              </label>
              <input
                type="number"
                min={7}
                max={365}
                value={lookbackDays}
                onChange={(e) => setLookbackDays(Math.max(7, Number(e.target.value) || 90))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
              />
              <span className="text-[10px] text-slate-400">Default: 90 days</span>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Max Scene Cloud (%)
              </label>
              <input
                type="number"
                min={5}
                max={100}
                value={maxCloudPct}
                onChange={(e) => setMaxCloudPct(Math.min(100, Math.max(5, Number(e.target.value) || 35)))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
              />
              <span className="text-[10px] text-slate-400">Default: 35%</span>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                NDVI Drop Threshold
              </label>
              <input
                type="number"
                step={0.02}
                min={0.05}
                max={0.8}
                value={ndviDropThreshold}
                onChange={(e) => setNdviDropThreshold(Math.max(0.05, Number(e.target.value) || 0.15))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
              />
              <span className="text-[10px] text-slate-400">Default: 0.15</span>
            </div>
            <div>
              <label className="block font-semibold text-slate-600 mb-1">
                Min Patch Size (pixels)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={minPatchPixels}
                onChange={(e) => setMinPatchPixels(Math.max(1, Number(e.target.value) || 3))}
                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-slate-900 font-semibold"
              />
              <span className="text-[10px] text-slate-400">Default: 3 (~300 m²)</span>
            </div>
          </div>
        )}
      </div>

      {/* Empty State: No Farms Yet */}
      {!isLoadingFarms && farms.length === 0 && (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <MapPin className="w-10 h-10 text-emerald-700 mx-auto" />
          <h2 className="text-base font-bold text-slate-900">Create a Farm & Field First</h2>
          <p className="text-xs text-slate-600 max-w-md mx-auto">
            Add your farm and crop fields in Farm Setup, then return here to outline your real field
            on the map and run a Sentinel-2 greenness scan.
          </p>
          <Link
            to="/farm-setup"
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" /> Go to Farm Setup
          </Link>
        </div>
      )}

      {/* Main Workspace */}
      {farms.length > 0 && selectedFieldId && (
        <>
          {/* Status / Alert Banners */}
          {isScanning && (
            <div className="px-4 py-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-900 text-xs font-semibold flex items-center gap-2.5">
              <Loader2 className="w-4 h-4 animate-spin text-sky-600 shrink-0" />
              <span>
                Scan in progress: querying Copernicus Sentinel-2 L2A catalog and comparing NDVI
                across two cloud-free captures...
              </span>
            </div>
          )}

          {!isLoadingField && overview && !overview.has_confirmed_boundary && (
            <div className="px-4 py-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold block">Real Field Boundary Required</span>
                <span>
                  Click <strong>Draw Boundary</strong> on the 2D map below to outline your actual
                  field in longitude and latitude, then save it. (3D Digital Twin layout coordinates
                  are strictly local and are never sent to Copernicus.)
                </span>
              </div>
            </div>
          )}

          {scanOutcomeBanner && (
            <div
              className={`px-4 py-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                scanOutcomeBanner.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : scanOutcomeBanner.type === 'info'
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : scanOutcomeBanner.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-950'
                  : 'bg-rose-50 border-rose-200 text-rose-900'
              }`}
            >
              {scanOutcomeBanner.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              ) : scanOutcomeBanner.type === 'info' ? (
                <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
              ) : scanOutcomeBanner.type === 'warning' ? (
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              )}
              <span className="font-medium leading-relaxed">{scanOutcomeBanner.text}</span>
            </div>
          )}

          {/* 2-Column Interactive Layout */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
            {/* LEFT / MAIN: Interactive 2D Map + Capture Dates Bar */}
            <div className="xl:col-span-8 space-y-4">
              {activeScan && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3" /> Previous Capture
                    </span>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5" title={activeScan.previous_capture_id || undefined}>
                      {formatCaptureDate(activeScan.previous_capture_date)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatCaptureTimeUtc(activeScan.previous_capture_date)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mean NDVI: {activeScan.mean_ndvi_previous?.toFixed(2) ?? '—'}
                      {activeScan.grid_metadata?.capture_coverage?.previous_usable_coverage_pct != null && (
                        <> · {activeScan.grid_metadata.capture_coverage.previous_usable_coverage_pct.toFixed(0)}% clear</>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1">
                      <Calendar className="w-3 h-3 text-emerald-600" /> Latest Capture
                    </span>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5" title={activeScan.latest_capture_id || undefined}>
                      {formatCaptureDate(activeScan.latest_capture_date)}
                    </div>
                    <div className="text-[10px] text-slate-400">
                      {formatCaptureTimeUtc(activeScan.latest_capture_date)}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Mean NDVI: {activeScan.mean_ndvi_latest?.toFixed(2) ?? '—'}
                      {activeScan.grid_metadata?.capture_coverage?.latest_usable_coverage_pct != null && (
                        <> · {activeScan.grid_metadata.capture_coverage.latest_usable_coverage_pct.toFixed(0)}% clear</>
                      )}
                    </div>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Usable Field Pixels
                    </span>
                    <div className="text-sm font-extrabold text-emerald-800 mt-0.5">
                      {activeScan.usable_coverage_pct.toFixed(0)}% ({activeScan.usable_pixel_count})
                    </div>
                    <div className="text-[11px] text-slate-500">Clouds/shadows excluded</div>
                  </div>

                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                      Flagged Spots
                    </span>
                    <div className="text-sm font-extrabold text-slate-900 mt-0.5 flex items-center gap-2">
                      <span>{activeScan.patches.length} Spot(s)</span>
                      {activeScan.is_cached_result && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-100 text-sky-800 text-[9px] font-bold">
                          CACHED
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-500">Less green patches</div>
                  </div>
                </div>
              )}

              <FieldMapCanvas
                fieldId={selectedFieldId}
                fieldName={overview?.field_name || 'Selected Field'}
                farmLatitude={overview?.farm_latitude}
                farmLongitude={overview?.farm_longitude}
                savedBoundary={overview?.boundary?.boundary_geojson}
                patches={activeScan?.patches || []}
                selectedPatchId={selectedPatch?.id || null}
                onSelectPatch={(p) => setSelectedPatch(p)}
                onSaveBoundary={handleSaveBoundary}
                isSavingBoundary={isSavingBoundary}
              />
            </div>

            {/* RIGHT: Flagged Inspection Spots & Ground-Truth Observation Log */}
            <div className="xl:col-span-4 space-y-4">
              {/* Inspection Spots List */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-extrabold text-slate-900">
                    Inspection Spots
                  </h2>
                  {activeScan && (
                    <span className="text-[11px] font-semibold text-slate-500">
                      {activeScan.patches.length} highlighted
                    </span>
                  )}
                </div>

                {!activeScan ? (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/70 text-xs text-slate-600 leading-relaxed">
                    {overview?.has_confirmed_boundary
                      ? 'No saved scan for this field boundary yet. Click Run Satellite Scan above to check for spots that became less green.'
                      : 'Draw and save the field boundary on the map first, then run a scan to locate inspection spots.'}
                  </div>
                ) : activeScan.patches.length === 0 ? (
                  <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-start gap-2">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                    <span>
                      No patches showed a significant drop in greenness between{' '}
                      <strong>{formatCaptureDate(activeScan.previous_capture_date)}</strong> and{' '}
                      <strong>{formatCaptureDate(activeScan.latest_capture_date)}</strong>.
                    </span>
                  </div>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {activeScan.patches.map((patch) => {
                      const isSel = selectedPatch?.id === patch.id;
                      return (
                        <button
                          key={patch.id}
                          type="button"
                          onClick={() => setSelectedPatch(patch)}
                          className={`w-full text-left p-3 rounded-xl border transition-all flex items-center justify-between ${
                            isSel
                              ? 'border-rose-500 bg-rose-50/70 shadow-xs'
                              : 'border-slate-200 hover:border-amber-400 bg-white'
                          }`}
                        >
                          <div>
                            <div className="flex items-center gap-2">
                              <span
                                className={`w-5 h-5 rounded-full text-[10px] font-extrabold flex items-center justify-center text-white ${
                                  isSel ? 'bg-rose-600' : 'bg-amber-600'
                                }`}
                              >
                                {patch.patch_index}
                              </span>
                              <span className="text-xs font-bold text-slate-900">
                                {patch.label}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold ${
                                  patch.severity === 'HIGH'
                                    ? 'bg-rose-100 text-rose-800'
                                    : 'bg-amber-100 text-amber-800'
                                }`}
                              >
                                {patch.severity === 'HIGH' ? 'Larger Drop' : 'Moderate Drop'}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 mt-1">
                              ~{Math.round(patch.area_sqm)} m² · NDVI {patch.mean_ndvi_previous.toFixed(2)} →{' '}
                              {patch.mean_ndvi_latest.toFixed(2)}
                            </div>
                          </div>
                          <div className="text-right">
                            <div className="text-xs font-extrabold text-rose-700">
                              -{patch.mean_ndvi_drop.toFixed(2)}
                            </div>
                            <div className="text-[10px] text-slate-400">NDVI drop</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Selected Spot Guidance + Ground-Truth Observation Form */}
              {activeScan && (
                <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 space-y-3">
                  {selectedPatch ? (
                    <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-amber-950">
                          {selectedPatch.label} Selected
                        </span>
                        <span className="text-[10px] font-mono text-amber-800">
                          {selectedPatch.centroid_lat.toFixed(5)}°, {selectedPatch.centroid_lon.toFixed(5)}°
                        </span>
                      </div>
                      <p className="text-xs font-bold text-amber-900">
                        {selectedPatch.prompt_message}
                      </p>
                      <p className="text-[11px] text-amber-800">
                        Greenness (NDVI) shifted from{' '}
                        <strong>{selectedPatch.mean_ndvi_previous.toFixed(2)}</strong> to{' '}
                        <strong>{selectedPatch.mean_ndvi_latest.toFixed(2)}</strong> across{' '}
                        {selectedPatch.pixel_count} pixels (~{Math.round(selectedPatch.area_sqm)} m²).
                      </p>
                    </div>
                  ) : (
                    <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
                      Record a general field inspection note linked to the{' '}
                      {formatCaptureDate(activeScan.latest_capture_date)} scan.
                    </div>
                  )}

                  <form onSubmit={handleCreateObservation} className="space-y-2.5">
                    <label className="block text-xs font-bold text-slate-800 flex items-center gap-1.5">
                      <ClipboardCheck className="w-3.5 h-3.5 text-emerald-700" />
                      <span>Record What You Found</span>
                    </label>
                    <textarea
                      rows={3}
                      value={obsNote}
                      onChange={(e) => setObsNote(e.target.value)}
                      placeholder={
                        selectedPatch
                          ? `e.g., Visited ${selectedPatch.label}: drip emitter clogged along row 4...`
                          : 'Describe what you observed when visiting the field...'
                      }
                      className="w-full px-3 py-2 text-xs rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-1 focus:ring-emerald-600 outline-none resize-none"
                    />

                    <div className="flex items-center justify-between gap-2">
                      <label className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
                        <Camera className="w-3.5 h-3.5 text-slate-600" />
                        <span className="truncate max-w-[140px]">
                          {obsPhoto ? obsPhoto.name : 'Add Photo (optional)'}
                        </span>
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          className="hidden"
                          onChange={(e) => setObsPhoto(e.target.files?.[0] || null)}
                        />
                      </label>

                      <button
                        type="submit"
                        disabled={isSubmittingObs || !obsNote.trim()}
                        className="px-4 py-1.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-400 text-white text-xs font-bold flex items-center gap-1.5"
                      >
                        {isSubmittingObs ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            <span>Saving...</span>
                          </>
                        ) : (
                          <span>Save Observation</span>
                        )}
                      </button>
                    </div>

                    {obsFeedback && (
                      <div
                        className={`text-[11px] font-semibold px-2.5 py-1.5 rounded-lg ${
                          obsFeedback.type === 'success'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-50 text-rose-800 border border-rose-200'
                        }`}
                      >
                        {obsFeedback.text}
                      </div>
                    )}
                  </form>
                </div>
              )}

              {/* Saved Field Observations Log */}
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-4 space-y-3">
                <h3 className="text-xs font-extrabold text-slate-900 uppercase tracking-wider">
                  Field Inspection Log ({observations.length})
                </h3>
                {observations.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No observations recorded for this field yet.
                  </p>
                ) : (
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                    {observations.map((obs) => (
                      <div
                        key={obs.id}
                        className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs"
                      >
                        <div className="flex items-center justify-between text-[10px] text-slate-400 mb-1">
                          <span>{formatDateTime(obs.observed_at)}</span>
                          {obs.patch_id && (
                            <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-bold">
                              Spot Linked
                            </span>
                          )}
                        </div>
                        <p className="text-slate-800 leading-relaxed whitespace-pre-wrap">
                          {obs.note}
                        </p>
                        {obs.has_photo && <ObservationPhotoThumb observationId={obs.id} />}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
