import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { farmApi } from '../services/api';
import {
  Farm,
  Plot,
  FarmIrrigationPlan,
  FieldIrrigationRecommendation,
  IrrigationRecord,
  CropGrowthPrediction,
  ActiveEquipmentItem,
} from '../types';
import { EventTimeline } from '../components/digital-twin/EventTimeline';
import {
  Droplets,
  Calendar,
  Clock,
  AlertTriangle,
  CheckCircle2,
  CloudRain,
  Sprout,
  Activity,
  Layers,
  Sparkles,
  RotateCcw,
  Plus,
  Compass,
  ArrowRight,
  Info,
  Timer,
  Check,
  ChevronDown,
  ChevronRight,
  Tractor,
  AlertCircle,
  Sprout,
} from 'lucide-react';

export const SmartIrrigationPage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const queryFarmId = searchParams.get('farmId');
  const queryPlotId = searchParams.get('plotId');

  const [farms, setFarms] = useState<Farm[]>([]);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');

  const [farmPlan, setFarmPlan] = useState<FarmIrrigationPlan | null>(null);
  const [plotRec, setPlotRec] = useState<FieldIrrigationRecommendation | null>(null);
  const [irrigationHistory, setIrrigationHistory] = useState<IrrigationRecord[]>([]);
  const [growthPred, setGrowthPred] = useState<CropGrowthPrediction | null>(null);
  const [activeEquipment, setActiveEquipment] = useState<ActiveEquipmentItem[]>([]);

  const [isLoading, setIsLoading] = useState(true);
  const [isLoadingPlots, setIsLoadingPlots] = useState(false);
  const [isLoggingIrrigation, setIsLoggingIrrigation] = useState(false);
  const [showLogModal, setShowLogModal] = useState(false);
  const [showPumpConfigModal, setShowPumpConfigModal] = useState(false);

  // Form state for logging irrigation
  const [logLitres, setLogLitres] = useState<number>(0);
  const [logDuration, setLogDuration] = useState<number>(60);
  const [logMethod, setLogMethod] = useState<string>('Drip Irrigation');
  const [logNotes, setLogNotes] = useState<string>('');

  // Form state for updating pump flow rate
  const [pumpFlowRate, setPumpFlowRate] = useState<number>(2500);

  // Active selected plot object
  const activePlot = useMemo(() => plots.find((p) => p.id === selectedPlotId) || null, [plots, selectedPlotId]);

  // 1. Load all available farms on mount
  useEffect(() => {
    const fetchFarms = async () => {
      try {
        setIsLoading(true);
        const data = await farmApi.getFarms();
        setFarms(data);
        if (data.length > 0) {
          const initialFarmId = queryFarmId && data.some((f) => f.id === queryFarmId)
            ? queryFarmId
            : data[0].id;
          setSelectedFarmId(initialFarmId);
        }
      } catch (err) {
        console.error('Error fetching farms:', err);
      } finally {
        setIsLoading(false);
      }
    };
    fetchFarms();
  }, [queryFarmId]);

  // 2. Load plots for selected farm from database
  useEffect(() => {
    const fetchPlotsForFarm = async () => {
      if (!selectedFarmId) {
        setPlots([]);
        setSelectedPlotId('');
        return;
      }
      try {
        setIsLoadingPlots(true);
        const plotList = await farmApi.getPlots(selectedFarmId);
        setPlots(plotList);
        if (plotList.length > 0) {
          const targetPlotId = queryPlotId && plotList.some((p) => p.id === queryPlotId)
            ? queryPlotId
            : plotList[0].id;
          setSelectedPlotId(targetPlotId);
        } else {
          setSelectedPlotId('');
          setPlotRec(null);
        }
      } catch (err) {
        console.error('Error fetching plots for farm:', err);
        setPlots([]);
        setSelectedPlotId('');
      } finally {
        setIsLoadingPlots(false);
      }
    };
    fetchPlotsForFarm();
  }, [selectedFarmId, queryPlotId]);

  // 3. Load irrigation plan and data when farm or plot changes
  const loadIrrigationData = useCallback(async () => {
    if (!selectedFarmId) return;
    try {
      // Fetch Farm Irrigation Plan
      const plan = await farmApi.getFarmIrrigationPlan(selectedFarmId);
      setFarmPlan(plan);

      // Fetch Active Equipment
      try {
        const eqData = await farmApi.getFarmActiveEquipment(selectedFarmId);
        setActiveEquipment(eqData.active_equipment || []);
      } catch (e) {
        console.warn('Error fetching active equipment:', e);
      }

      // Fetch Selected Plot Deep Details
      if (selectedPlotId) {
        const rec = await farmApi.getPlotIrrigation(selectedFarmId, selectedPlotId);
        setPlotRec(rec);
        setLogLitres(Math.round(rec.gross_irrigation_req_litres));
        setLogMethod(rec.irrigation_type || 'Drip Irrigation');
        if (rec.pump_duration_minutes) {
          setLogDuration(rec.pump_duration_minutes);
        }

        const hist = await farmApi.getPlotIrrigationHistory(selectedFarmId, selectedPlotId);
        setIrrigationHistory(hist);

        try {
          const g = await farmApi.getPlotGrowth(selectedPlotId);
          setGrowthPred(g);
        } catch (e) {
          console.warn('Error fetching growth prediction:', e);
        }
      }
    } catch (err) {
      console.error('Error loading smart irrigation data:', err);
    }
  }, [selectedFarmId, selectedPlotId]);

  useEffect(() => {
    loadIrrigationData();
  }, [loadIrrigationData]);

  // Submit completed irrigation log
  const handleLogIrrigationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmId || !selectedPlotId) return;

    try {
      setIsLoggingIrrigation(true);
      await farmApi.logIrrigationRecord(selectedFarmId, selectedPlotId, {
        water_applied_litres: logLitres,
        duration_minutes: logDuration,
        irrigation_method: logMethod,
        notes: logNotes,
        applied_at: new Date().toISOString(),
      });
      setShowLogModal(false);
      setLogNotes('');
      // Reload recommendation and history
      await loadIrrigationData();
    } catch (err) {
      console.error('Error logging irrigation:', err);
    } finally {
      setIsLoggingIrrigation(false);
    }
  };

  // Submit pump capacity update
  const handleSavePumpFlow = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPlotId) return;
    try {
      await farmApi.updatePlotAgriculture(selectedPlotId, {
        pump_discharge_lph: pumpFlowRate,
      });
      setShowPumpConfigModal(false);
      await loadIrrigationData();
    } catch (err) {
      console.error('Error saving pump flow rate:', err);
    }
  };

  const getStatusBadge = (status: string, urgency: string) => {
    switch (status) {
      case 'IRRIGATION_REQUIRED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 border border-red-300 flex items-center gap-1.5 animate-pulse">
            <AlertTriangle className="w-3.5 h-3.5 text-red-600" />
            IRRIGATION REQUIRED ({urgency})
          </span>
        );
      case 'IRRIGATION_RECOMMENDED_SOON':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-600" />
            IRRIGATION RECOMMENDED SOON
          </span>
        );
      case 'INITIAL_ESTIMATE_LOW_CONFIDENCE':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-amber-600" />
            ESTIMATED — LOW CONFIDENCE (BASELINE ASSUMPTION)
          </span>
        );
      case 'RAINFALL_EXPECTED':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1.5">
            <CloudRain className="w-3.5 h-3.5 text-blue-600" />
            RAINFALL EXPECTED (HOLD IRRIGATION)
          </span>
        );
      case 'INSUFFICIENT_DATA':
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-800 border border-slate-300 flex items-center gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 text-slate-600" />
            INSUFFICIENT DATA (CROP REQUIRED)
          </span>
        );
      case 'SUFFICIENT_MOISTURE':
      default:
        return (
          <span className="px-3 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            SUFFICIENT MOISTURE
          </span>
        );
    }
  };

  const getProvenanceBadge = (confidence?: string) => {
    switch (confidence) {
      case 'HIGH':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300 flex items-center gap-1">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            High Confidence · Measured Telemetry
          </span>
        );
      case 'MEDIUM':
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800 border border-blue-300 flex items-center gap-1">
            <Activity className="w-3 h-3 text-blue-600" />
            Medium Confidence · Water Balance Model
          </span>
        );
      case 'LOW_ASSUMED_BASELINE':
      default:
        return (
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3 text-amber-600" />
            Estimated — Low Confidence · Baseline Assumption
          </span>
        );
    }
  };

  return (
    <div className="space-y-6 max-w-7xl mx-auto pb-12">
      {/* 1. Header Bar with Minimal User Input (Farm & Field Selection) */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-600 flex items-center justify-center font-bold text-lg">
              💧
            </div>
            <div>
              <h1 className="text-xl font-extrabold text-slate-900 tracking-tight">
                Smart Irrigation Management
              </h1>
              <p className="text-xs text-slate-500">
                Precision FAO-56 crop water requirement, Open-Meteo ET0, and pump scheduling
              </p>
            </div>
          </div>
        </div>

        {/* Minimal Input Selectors */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Farm Selector */}
          <div className="flex flex-col">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Active Farm
            </label>
            <select
              value={selectedFarmId}
              onChange={(e) => setSelectedFarmId(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            >
              {farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.location_name})
                </option>
              ))}
            </select>
          </div>

          {/* Field Parcel Selector */}
          <div className="flex flex-col">
            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
              Field Parcel
            </label>
            <select
              value={selectedPlotId}
              onChange={(e) => setSelectedPlotId(e.target.value)}
              className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs font-semibold text-slate-800 focus:outline-hidden focus:ring-2 focus:ring-blue-500"
            >
              {plots.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {p.crop_type || 'Crop'} ({p.area_acres} ac)
                </option>
              ))}
            </select>
          </div>

          {/* Link to 3D Digital Twin View */}
          <div className="flex flex-col justify-end">
            <Link
              to="/digital-twin"
              className="px-3 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Compass className="w-3.5 h-3.5" />
              <span>3D Digital Twin</span>
            </Link>
          </div>
        </div>
      </div>

      {/* 2. Automatically Retrieved Field Agricultural Profile */}
      {activePlot && (
        <div className="bg-slate-900 text-white rounded-2xl p-5 shadow-md space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-2xl">🌱</span>
              <div>
                <div className="text-xs font-bold text-slate-400 uppercase tracking-wider">
                  Field Profile: {activePlot.name}
                </div>
                <div className="text-base font-extrabold text-emerald-400">
                  {activePlot.crop_type || 'Unspecified Crop'}{' '}
                  {activePlot.crop_variety ? `(${activePlot.crop_variety})` : ''} · {activePlot.area_acres} Acres
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs">
              <div>
                <span className="text-slate-400 block text-[10px]">Soil Type</span>
                <span className="font-semibold text-slate-200">{activePlot.soil_type || 'Clay Loam'}</span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Growth Stage</span>
                <span className={`font-semibold ${growthPred && growthPred.is_available ? 'text-amber-400' : 'text-amber-300/80 text-[11px]'}`}>
                  {growthPred && growthPred.is_available
                    ? growthPred.current_growth_stage
                    : 'Growth Estimate Unavailable (Illustrative 3D)'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Irrigation Method</span>
                <span className="font-semibold text-sky-400">
                  {activePlot.irrigation_type || 'Drip Irrigation'}
                </span>
              </div>
              <div>
                <span className="text-slate-400 block text-[10px]">Pump Flow Rate</span>
                <div className="flex items-center gap-1">
                  <span className="font-semibold text-slate-200">
                    {plotRec?.pump_discharge_lph
                      ? `${plotRec.pump_discharge_lph.toLocaleString()} L/hr`
                      : 'Unconfigured'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPumpConfigModal(true)}
                    className="text-[10px] text-blue-400 hover:underline"
                  >
                    Edit
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* Thermal Progress towards Maturity Threshold */}
          {growthPred && growthPred.is_available ? (
            <div className="w-full pt-3 border-t border-white/10 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-400 flex items-center gap-1.5 text-[11px]">
                  <Sprout className="w-3.5 h-3.5 text-emerald-400" /> Thermal Progress towards Maturity Threshold (GDD)
                </span>
                <span className="font-mono font-bold text-emerald-400 text-xs">
                  {growthPred.growth_progress_pct}%
                </span>
              </div>
              <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-white/10">
                <div
                  className="bg-gradient-to-r from-emerald-500 to-amber-500 h-full rounded-full transition-all duration-500"
                  style={{ width: `${growthPred.growth_progress_pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-[10px] text-slate-400">
                <span>Accumulated Heat Units: {growthPred.thermal_parameters?.accumulated_gdd || 0} / {growthPred.thermal_parameters?.required_maturity_gdd || 1500} °C-d</span>
                <span className="italic text-slate-400">Thermal heat unit accumulation — not confirmed physical harvest</span>
              </div>
            </div>
          ) : (
            <div className="w-full pt-2.5 border-t border-white/10 flex items-center gap-2 text-[11px] text-amber-300/90">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Sowing date not recorded — enter planting date in Plot Settings to calculate thermal GDD accumulation and unlock real-time phenological tracking. (3D plants illustrative)</span>
            </div>
          )}
        </div>
      )}

      {/* Empty State when no plots exist in selected farm */}
      {plots.length === 0 && !isLoadingPlots && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-8 shadow-xs text-center space-y-3">
          <div className="w-12 h-12 rounded-full bg-slate-100 flex items-center justify-center mx-auto text-xl">
            🌾
          </div>
          <h3 className="font-bold text-slate-800 text-sm">No Field Plots in this Farm</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            This farm currently has no configured field parcels. Create a plot in Farm Setup or the 3D Digital Twin to calculate precision crop water requirements.
          </p>
          <div className="pt-2">
            <Link
              to="/farm-setup"
              className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl transition-colors shadow-xs"
            >
              Configure Fields in Farm Setup
            </Link>
          </div>
        </div>
      )}

      {/* 3. Primary Dashboard Grid: Recommendation Hero + Water Balance + Log Form */}
      {plotRec && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* LEFT 2 COLS: Primary Decision Recommendation Hero */}
          <div className="lg:col-span-2 space-y-6">
            {/* Recommendation Status Hero Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
                <div>
                  <div className="text-xs text-slate-500 font-bold uppercase tracking-wider mb-1">
                    Smart Irrigation Assessment
                  </div>
                  <div className="text-lg font-extrabold text-slate-900">
                    {plotRec.plot_name}
                  </div>
                </div>
                <div>{getStatusBadge(plotRec.status, plotRec.urgency)}</div>
              </div>

              {/* Data Provenance & Confidence Attribution */}
              <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs">
                <div className="flex items-center gap-2">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider">
                    Data Provenance:
                  </span>
                  {getProvenanceBadge(plotRec.confidence_level)}
                </div>
                <div className="text-[10px] text-slate-600">
                  {plotRec.soil_moisture_pct !== null && plotRec.soil_moisture_pct !== undefined ? (
                    <span>Direct Soil Telemetry: <strong>{plotRec.soil_moisture_pct}%</strong></span>
                  ) : plotRec.last_irrigated_at ? (
                    <span>Last Logged Irrigation: <strong>{new Date(plotRec.last_irrigated_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</strong></span>
                  ) : (
                    <span className="italic text-amber-800 font-medium">Assumed Baseline (55% RAW) · No Prior Irrigations</span>
                  )}
                </div>
              </div>

              {/* Informative Guidance Alert for Baseline Assumption */}
              {plotRec.confidence_level === 'LOW_ASSUMED_BASELINE' && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <strong className="font-bold block">Assumed Baseline Root-Zone Depletion:</strong>
                    <span className="text-[11px] leading-relaxed text-amber-800">
                      No measured soil moisture reading or previous irrigation events are recorded for this plot. Root-zone depletion is currently estimated using a baseline assumption (55% RAW). Log an irrigation event below or enter soil moisture in Plot Settings to calibrate active water balance calculations.
                    </span>
                  </div>
                </div>
              )}

              {/* Core Metrics Highlight */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-100 space-y-1">
                  <span className="text-[11px] font-bold text-blue-800 uppercase tracking-wider">
                    Gross Water Needed
                  </span>
                  <div className="text-2xl font-black text-blue-900">
                    {Math.round(plotRec.gross_irrigation_req_litres).toLocaleString()}{' '}
                    <span className="text-xs font-bold text-blue-700">Litres</span>
                  </div>
                  <div className="text-[11px] text-blue-700 font-medium">
                    Depth: {plotRec.gross_irrigation_req_mm} mm ({plotRec.net_irrigation_req_mm} mm net)
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-100 space-y-1">
                  <span className="text-[11px] font-bold text-amber-800 uppercase tracking-wider">
                    Recommended Timing
                  </span>
                  <div className="text-base font-black text-amber-950 flex items-center gap-1.5 mt-1">
                    <Clock className="w-4 h-4 text-amber-600" />
                    <span>{plotRec.recommended_timing.split(' ')[0]} {plotRec.recommended_timing.split(' ')[1] || 'Morning'}</span>
                  </div>
                  <div className="text-[11px] text-amber-700 font-medium">
                    {plotRec.recommended_timing}
                  </div>
                </div>

                <div className="p-4 rounded-xl bg-purple-50/70 border border-purple-100 space-y-1">
                  <span className="text-[11px] font-bold text-purple-800 uppercase tracking-wider">
                    Pump Run Duration
                  </span>
                  <div className="text-2xl font-black text-purple-900">
                    {plotRec.pump_duration_minutes !== null ? (
                      `${Math.floor(plotRec.pump_duration_minutes / 60)}h ${plotRec.pump_duration_minutes % 60}m`
                    ) : (
                      <span className="text-xs font-bold text-purple-700">Set Flow Rate</span>
                    )}
                  </div>
                  <div className="text-[11px] text-purple-700 font-medium">
                    {plotRec.pump_discharge_lph
                      ? `@ ${plotRec.pump_discharge_lph} L/hr pump capacity`
                      : 'Flow rate unconfigured'}
                  </div>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100">
                <div className="text-xs text-slate-500 font-medium">
                  Next assessment scheduled in{' '}
                  <strong className="text-slate-800">{plotRec.next_assessment_hours} hours</strong>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowLogModal(true)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl flex items-center gap-1.5 shadow-sm transition-colors"
                  >
                    <Check className="w-4 h-4" />
                    <span>Log Completed Irrigation</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Scientific FAO-56 Water Balance Breakdown */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Scientific FAO-56 Soil Water Balance
                  </h3>
                </div>
                <span className="text-[11px] font-mono text-slate-500">
                  Open-Meteo High-Resolution Telemetry
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Reference ET0</span>
                  <span className="text-sm font-bold text-slate-800">
                    {plotRec.et0_mm_day} mm/day
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Crop Factor (Kc)</span>
                  <span className="text-sm font-bold text-slate-800">{plotRec.kc}</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Crop ETc</span>
                  <span className="text-sm font-bold text-slate-800">
                    {plotRec.etc_mm_day} mm/day
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Root Depth (Zr)</span>
                  <span className="text-sm font-bold text-slate-800">
                    {plotRec.rooting_depth_m} m
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Soil TAW</span>
                  <span className="text-sm font-bold text-slate-800">{plotRec.taw_mm} mm</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Stress Limit (RAW)</span>
                  <span className="text-sm font-bold text-slate-800">{plotRec.raw_mm} mm</span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Current Depletion</span>
                  <span
                    className={`text-sm font-bold ${plotRec.current_depletion_mm >= plotRec.raw_mm
                      ? 'text-red-600'
                      : 'text-slate-800'
                      }`}
                  >
                    {plotRec.current_depletion_mm} mm
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
                  <span className="text-[10px] text-slate-500 block">Efficiency (η)</span>
                  <span className="text-sm font-bold text-slate-800">
                    {plotRec.application_efficiency_pct}%
                  </span>
                </div>
              </div>

              {/* Calculation Notes */}
              {plotRec.calculation_notes && plotRec.calculation_notes.length > 0 && (
                <div className="bg-slate-50/80 rounded-xl p-3 border border-slate-100 space-y-1">
                  <span className="text-[10px] font-bold text-slate-600 uppercase tracking-wider block">
                    Calculation Transparency & Field Observations
                  </span>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600">
                    {plotRec.calculation_notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Field Phenology & Activity Timeline */}
            {activePlot && (
              <EventTimeline
                plot={activePlot}
                cropPrediction={growthPred}
                irrigationHistory={irrigationHistory}
                activeEquipment={activeEquipment}
              />
            )}
          </div>

          {/* RIGHT COL: Farm-Wide Status Overview & Past Irrigation History */}
          <div className="space-y-6">
            {/* Farm-wide Irrigation Plan Summary */}
            {farmPlan && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
                <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Farm Water Demand
                  </h3>
                  <span className="text-[11px] text-blue-600 font-bold">
                    {farmPlan.total_farm_water_req_litres.toLocaleString()} L Total
                  </span>
                </div>

                <div className="space-y-2.5">
                  {farmPlan.fields.map((f) => (
                    <div
                      key={f.plot_id}
                      onClick={() => setSelectedPlotId(f.plot_id)}
                      className={`p-3 rounded-xl border cursor-pointer transition-all ${f.plot_id === selectedPlotId
                        ? 'bg-blue-50/60 border-blue-400 ring-1 ring-blue-400/40'
                        : 'bg-slate-50/70 border-slate-200/70 hover:bg-white'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-bold text-slate-900">{f.plot_name}</span>
                        <span
                          className={`text-[9px] px-1.5 py-0.2 rounded-full font-bold ${f.status === 'IRRIGATION_REQUIRED'
                            ? 'bg-red-100 text-red-800'
                            : f.status === 'RAINFALL_EXPECTED'
                              ? 'bg-blue-100 text-blue-800'
                              : 'bg-emerald-100 text-emerald-800'
                            }`}
                        >
                          {f.status === 'IRRIGATION_REQUIRED'
                            ? 'NEEDS WATER'
                            : f.status === 'RAINFALL_EXPECTED'
                              ? 'RAIN HOLD'
                              : 'OPTIMAL'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500">
                        <span>{f.crop_type} · {f.area_acres} ac</span>
                        <span className="font-bold text-slate-800">
                          {Math.round(f.gross_irrigation_req_litres).toLocaleString()} L
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Weather & Rainfall 48-Hour Forecast */}
            {farmPlan?.weather_summary && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
                <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Precipitation & Climate
                  </h3>
                  <span className="text-[10px] text-slate-400">Open-Meteo Satellite</span>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <div>
                    <span className="text-slate-400 block text-[10px]">Current Temp</span>
                    <span className="font-extrabold text-slate-800 text-base">
                      {farmPlan.weather_summary.current_temp || 28}°C
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">Humidity</span>
                    <span className="font-bold text-slate-700">
                      {farmPlan.weather_summary.current_humidity || 60}%
                    </span>
                  </div>
                  <div>
                    <span className="text-slate-400 block text-[10px]">48h Rainfall</span>
                    <span className="font-bold text-blue-600">
                      {farmPlan.weather_summary.forecast_rain_48h_mm} mm
                    </span>
                  </div>
                </div>
              </div>
            )}

            {/* Past Irrigation History Table */}
            <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-3">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Past Irrigation History
                </h3>
                <span className="text-[10px] text-slate-400">{irrigationHistory.length} record(s)</span>
              </div>

              {irrigationHistory.length === 0 ? (
                <div className="py-6 text-center text-slate-400 text-xs">
                  No completed irrigation records found.
                </div>
              ) : (
                <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                  {irrigationHistory.map((rec) => (
                    <div
                      key={rec.id}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-100 text-xs space-y-1"
                    >
                      <div className="flex items-center justify-between font-bold text-slate-800">
                        <span>{rec.irrigation_method || 'Drip'}</span>
                        <span className="text-blue-600 font-mono">
                          {rec.water_applied_litres
                            ? `${Math.round(rec.water_applied_litres).toLocaleString()} L`
                            : `${rec.water_applied_mm || 0} mm`}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px] text-slate-500">
                        <span>{new Date(rec.applied_at).toLocaleDateString()} · {rec.duration_minutes || 0} mins</span>
                        <span className="font-semibold text-emerald-600">{rec.source}</span>
                      </div>
                      {rec.notes && (
                        <p className="text-[10px] text-slate-600 italic">{rec.notes}</p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* 4. MODAL: Log Completed Irrigation Record */}
      {showLogModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Log Completed Irrigation Event
              </h3>
              <button
                type="button"
                onClick={() => setShowLogModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleLogIrrigationSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Water Volume Applied (Litres)
                </label>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={logLitres}
                  onChange={(e) => setLogLitres(parseFloat(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Duration (Minutes)
                </label>
                <input
                  type="number"
                  min="1"
                  value={logDuration}
                  onChange={(e) => setLogDuration(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Irrigation Method
                </label>
                <select
                  value={logMethod}
                  onChange={(e) => setLogMethod(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-900"
                >
                  <option value="Drip Irrigation">Drip Irrigation</option>
                  <option value="Sprinkler Irrigation">Sprinkler Irrigation</option>
                  <option value="Canal Furrow">Canal Furrow</option>
                  <option value="Basin / Flood">Basin / Flood</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Field Notes / Observations (Optional)
                </label>
                <textarea
                  rows={2}
                  value={logNotes}
                  onChange={(e) => setLogNotes(e.target.value)}
                  placeholder="e.g. Cleaned drip filters, operated morning cycle..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowLogModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isLoggingIrrigation}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold shadow-xs"
                >
                  {isLoggingIrrigation ? 'Saving...' : 'Confirm & Save Log'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 5. MODAL: Configure Pump Flow Rate */}
      {showPumpConfigModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-sm w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-sm font-bold text-slate-900">
                Configure Pump Flow Rate
              </h3>
              <button
                type="button"
                onClick={() => setShowPumpConfigModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePumpFlow} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Pump Discharge Capacity (Litres per Hour)
                </label>
                <input
                  type="number"
                  min="100"
                  step="50"
                  value={pumpFlowRate}
                  onChange={(e) => setPumpFlowRate(parseFloat(e.target.value) || 0)}
                  placeholder="e.g. 2500"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-bold text-slate-900"
                  required
                />
                <span className="text-[10px] text-slate-500 mt-1 block">
                  Typical 5 HP agricultural borewell pump delivers 2,000 - 4,000 L/hr.
                </span>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowPumpConfigModal(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-xl text-xs font-bold shadow-xs"
                >
                  Save Capacity
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

