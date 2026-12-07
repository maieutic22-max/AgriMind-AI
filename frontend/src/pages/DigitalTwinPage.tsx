import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FarmScene } from '../modules/digital-twin/FarmScene';
import { StatusBadge } from '../components/ui/StatusBadge';
import { farmApi } from '../services/api';
import {
  Farm,
  Plot,
  CropType,
  GrowthStage,
  FarmWeatherResponse,
  CropGrowthPrediction,
  PlotAgriculturalInput,
  FieldIrrigationRecommendation,
  ActiveEquipmentItem,
} from '../types';
import {
  Layers,
  Play,
  Plus,
  AlertCircle,
  Loader2,
  CheckCircle2,
  Info,
  MapPin,
  Sprout,
  Activity,
  ChevronRight,
  ChevronLeft,
  Droplets,
  CloudSun,
  Thermometer,
  Wind,
  Calendar,
  Sparkles,
  Save,
  RotateCcw,
  ShieldAlert,
  Sliders,
  ExternalLink,
  AlertTriangle,
} from 'lucide-react';

const CROP_OPTIONS: CropType[] = [
  'Maize',
  'Soybean',
  'Rice',
  'Wheat',
  'Sugarcane',
  'Cotton',
  'Groundnut',
  'Vegetables',
  'Fallow',
];

const IRRIGATION_OPTIONS = [
  'Drip Irrigation',
  'Sprinkler',
  'Canal Furrow',
  'Rainfed (Dryland)',
];

// Fallback demo plots only if database has zero farms
const DEMO_FALLBACK_PLOTS: Plot[] = [
  {
    id: 'demo-plot-1',
    farm_id: 'demo-farm-id',
    name: 'North Sugarcane Parcel',
    area_acres: 2.5,
    soil_type: 'Medium Black Clay Loam',
    crop_type: 'Sugarcane',
    crop_variety: 'Co-86032 (High Recovery)',
    planting_date: '2025-10-15',
    soil_ph: 7.2,
    irrigation_type: 'Drip Irrigation',
    soil_moisture: 72,
    health_score: 94,
    status: 'ACTIVE',
    polygon_coords: [
      [-7, -5],
      [-1, -5],
      [-1, 0],
      [-7, 0],
    ],
  },
  {
    id: 'demo-plot-2',
    farm_id: 'demo-farm-id',
    name: 'Central Maize Field',
    area_acres: 3.5,
    soil_type: 'Deep Black Cotton Soil',
    crop_type: 'Maize',
    crop_variety: 'Pioneer 3396 Hybrid',
    planting_date: '2026-01-10',
    soil_ph: 6.8,
    irrigation_type: 'Canal Furrow',
    soil_moisture: 65,
    health_score: 88,
    status: 'ACTIVE',
    polygon_coords: [
      [0, -4],
      [7, -4],
      [7, 2],
      [0, 2],
    ],
  },
  {
    id: 'demo-plot-3',
    farm_id: 'demo-farm-id',
    name: 'South Golden Wheat',
    area_acres: 2.5,
    soil_type: 'Red Sandy Loam',
    crop_type: 'Wheat',
    crop_variety: 'HD-2967 (Rust Resistant)',
    planting_date: '2025-11-20',
    soil_ph: 6.5,
    irrigation_type: 'Sprinkler',
    soil_moisture: 58,
    health_score: 91,
    status: 'ACTIVE',
    polygon_coords: [
      [-5, 3],
      [5, 3],
      [5, 8],
      [-5, 8],
    ],
  },
];

export const DigitalTwinPage: React.FC = () => {
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string | null>(null);
  const [plots, setPlots] = useState<Plot[]>([]);
  const [selectedPlot, setSelectedPlot] = useState<Plot | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Live Weather & Agronomic Predictions state
  const [farmWeather, setFarmWeather] = useState<FarmWeatherResponse | null>(null);
  const [farmGrowth, setFarmGrowth] = useState<Record<string, CropGrowthPrediction>>({});
  const [farmIrrigation, setFarmIrrigation] = useState<Record<string, FieldIrrigationRecommendation>>({});
  const [activeEquipment, setActiveEquipment] = useState<ActiveEquipmentItem[]>([]);
  const [isLoadingWeather, setIsLoadingWeather] = useState(false);

  // UI Panels state
  const queryParams = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
  const initialLeftDrawer = queryParams ? queryParams.get('leftDrawer') !== 'false' : true;
  const initialRightDrawer = queryParams ? queryParams.get('rightDrawer') !== 'false' : true;
  const [isLeftDrawerOpen, setIsLeftDrawerOpen] = useState(initialLeftDrawer);
  const [isRightDrawerOpen, setIsRightDrawerOpen] = useState(initialRightDrawer);
  const [showForecastStrip, setShowForecastStrip] = useState(false);
  const [isAutoArranging, setIsAutoArranging] = useState(false);

  // Timeline Slider state
  const [timelineDay, setTimelineDay] = useState<number>(35);
  const [isTimelineScrubbing, setIsTimelineScrubbing] = useState(false);

  // Plot Agriculture Editor state
  const [editCropType, setEditCropType] = useState<CropType>('Maize');
  const [editVariety, setEditVariety] = useState<string>('');
  const [editPlantingDate, setEditPlantingDate] = useState<string>('');
  const [editSoilPh, setEditSoilPh] = useState<number>(6.8);
  const [editIrrigation, setEditIrrigation] = useState<string>('Drip Irrigation');
  const [isSavingAgri, setIsSavingAgri] = useState(false);
  const [saveSuccessMsg, setSaveSuccessMsg] = useState<string | null>(null);

  // Simulation scenario state
  const [simAlternative, setSimAlternative] = useState<CropType>('Maize');
  const [simWater, setSimWater] = useState(85);
  const [simResult, setSimResult] = useState<string | null>(null);

  // Load weather and crop growth predictions for a farm
  const loadFarmWeatherAndGrowth = useCallback(async (farmId: string) => {
    setIsLoadingWeather(true);
    try {
      // 1. Fetch live weather
      const weatherRes = await farmApi.getFarmWeather(farmId);
      setFarmWeather(weatherRes);

      // 2. Fetch batch crop growth predictions
      const growthList = await farmApi.getFarmGrowth(farmId);
      const growthMap: Record<string, CropGrowthPrediction> = {};
      growthList.forEach((pred) => {
        growthMap[pred.plot_id] = pred;
      });
      setFarmGrowth(growthMap);

      // 3. Fetch Smart Irrigation Recommendations
      try {
        const plan = await farmApi.getFarmIrrigationPlan(farmId);
        const irrigMap: Record<string, FieldIrrigationRecommendation> = {};
        plan.fields.forEach((f) => {
          irrigMap[f.plot_id] = f;
        });
        setFarmIrrigation(irrigMap);
      } catch (e) {
        console.warn('Irrigation plan fallback', e);
      }

      // 4. Fetch Active Equipment Fleet
      try {
        const eqData = await farmApi.getFarmActiveEquipment(farmId);
        setActiveEquipment(eqData.active_equipment || []);
      } catch (e) {
        console.warn('Active equipment fleet fallback', e);
      }
    } catch (err) {
      console.warn('Weather or growth prediction fallback', err);
    } finally {
      setIsLoadingWeather(false);
    }
  }, []);

  // Load farm plots
  const loadFarmPlots = useCallback(
    async (farmId: string) => {
      try {
        const farmData = await farmApi.getFarmById(farmId);
        const rawPlots =
          farmData.plots && farmData.plots.length > 0
            ? farmData.plots
            : await farmApi.getPlots(farmId);

        // Decorate plots with attributes
        const decoratedPlots: Plot[] = rawPlots.map((p, idx) => ({
          ...p,
          crop_type: p.crop_type || CROP_OPTIONS[idx % CROP_OPTIONS.length],
          growth_stage: p.growth_stage || (idx % 2 === 0 ? 'Vegetative' : 'Flowering'),
          irrigation_type: p.irrigation_type || (idx % 2 === 0 ? 'Drip Irrigation' : 'Canal Furrow'),
          soil_moisture: p.soil_moisture || Math.round(60 + ((idx * 7) % 25)),
          health_score: p.health_score || Math.round(85 + ((idx * 4) % 12)),
        }));

        setPlots(decoratedPlots);
        if (decoratedPlots.length > 0) {
          const firstPlot = decoratedPlots[0];
          setSelectedPlot(firstPlot);
          setEditCropType((firstPlot.crop_type as CropType) || 'Maize');
          setEditVariety(firstPlot.crop_variety || '');
          setEditPlantingDate(firstPlot.planting_date ? firstPlot.planting_date.split('T')[0] : '');
          setEditSoilPh(firstPlot.soil_ph || 6.8);
          setEditIrrigation(firstPlot.irrigation_type || 'Drip Irrigation');
        }
      } catch (err: unknown) {
        console.error('Failed to load farm plots', err);
        setError('Unable to load plot boundaries for selected farm.');
      }
    },
    []
  );

  // Auto-arrange layout handler
  const handleAutoArrange = async () => {
    if (!selectedFarmId) return;
    setIsAutoArranging(true);
    try {
      const res = await farmApi.regenerateFarmLayout(selectedFarmId);
      if (res.plots && res.plots.length > 0) {
        const decoratedPlots: Plot[] = res.plots.map((p, idx) => ({
          ...p,
          crop_type: p.crop_type || CROP_OPTIONS[idx % CROP_OPTIONS.length],
          growth_stage: p.growth_stage || (idx % 2 === 0 ? 'Vegetative' : 'Flowering'),
          irrigation_type: p.irrigation_type || (idx % 2 === 0 ? 'Drip Irrigation' : 'Canal Furrow'),
          soil_moisture: p.soil_moisture || Math.round(60 + ((idx * 7) % 25)),
          health_score: p.health_score || Math.round(85 + ((idx * 4) % 12)),
        }));
        setPlots(decoratedPlots);
      }
    } catch (err) {
      console.error('Failed to auto-arrange farm layout:', err);
    } finally {
      setIsAutoArranging(false);
    }
  };

  // Load user farms on mount
  const loadUserFarms = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const userFarms = await farmApi.getFarms();
      setFarms(userFarms);

      if (userFarms.length > 0) {
        const activeFarm = userFarms[0];
        setSelectedFarmId(activeFarm.id);
        setIsDemoMode(false);
        await Promise.all([loadFarmPlots(activeFarm.id), loadFarmWeatherAndGrowth(activeFarm.id)]);
      } else {
        setIsDemoMode(true);
        setPlots(DEMO_FALLBACK_PLOTS);
        const first = DEMO_FALLBACK_PLOTS[0];
        setSelectedPlot(first);
        setEditCropType((first.crop_type as CropType) || 'Maize');
        setEditVariety(first.crop_variety || '');
        setEditPlantingDate(first.planting_date || '2026-01-15');
        setEditSoilPh(first.soil_ph || 7.0);
        setEditIrrigation(first.irrigation_type || 'Drip Irrigation');
      }
    } catch (err: unknown) {
      console.warn('Backend farms unreachable, activating demo mode fallback', err);
      setIsDemoMode(true);
      setPlots(DEMO_FALLBACK_PLOTS);
      setSelectedPlot(DEMO_FALLBACK_PLOTS[0]);
    } finally {
      setIsLoading(false);
    }
  }, [loadFarmPlots, loadFarmWeatherAndGrowth]);

  useEffect(() => {
    loadUserFarms();
  }, [loadUserFarms]);

  // Handle farm selection change
  const handleSelectFarm = async (farmId: string) => {
    setSelectedFarmId(farmId);
    setIsDemoMode(false);
    setSelectedPlot(null);
    setIsTimelineScrubbing(false);
    await Promise.all([loadFarmPlots(farmId), loadFarmWeatherAndGrowth(farmId)]);
  };

  // Sync edit form when selectedPlot changes
  const handleSelectPlot = (plot: Plot | null) => {
    setSelectedPlot(plot);
    if (plot) {
      setEditCropType((plot.crop_type as CropType) || 'Maize');
      setEditVariety(plot.crop_variety || '');
      setEditPlantingDate(plot.planting_date ? plot.planting_date.split('T')[0] : '');
      setEditSoilPh(plot.soil_ph || 6.8);
      setEditIrrigation(plot.irrigation_type || 'Drip Irrigation');

      // Sync timeline to plot's actual days after planting if available
      const pred = farmGrowth[plot.id];
      if (pred && !isTimelineScrubbing) {
        setTimelineDay(pred.days_after_planting);
      }
    }
  };

  // Active prediction for currently selected plot
  const activePlotPrediction = useMemo(() => {
    if (!selectedPlot) return null;
    return farmGrowth[selectedPlot.id] || null;
  }, [selectedPlot, farmGrowth]);

  // Determine current timeline stage override based on scrubbed day
  const timelineStageOverride = useMemo<GrowthStage | null>(() => {
    if (!isTimelineScrubbing) return null;
    if (timelineDay < 8) return 'Preparation';
    if (timelineDay < 25) return 'Seedling';
    if (timelineDay < 65) return 'Vegetative';
    if (timelineDay < 95) return 'Flowering';
    if (timelineDay < 125) return 'Maturity';
    return 'Harvested';
  }, [timelineDay, isTimelineScrubbing]);

  // Save agricultural parameters to backend
  const handleSaveAgriculturalParameters = async () => {
    if (!selectedPlot) return;
    setIsSavingAgri(true);
    setSaveSuccessMsg(null);
    try {
      const payload: PlotAgriculturalInput = {
        crop_type: editCropType,
        crop_variety: editVariety,
        planting_date: editPlantingDate ? `${editPlantingDate}T00:00:00Z` : undefined,
        soil_ph: editSoilPh,
        irrigation_type: editIrrigation,
      };

      const updated = await farmApi.updatePlotAgriculture(selectedPlot.id, payload);

      // Update plot in local state
      const mergedPlot: Plot = {
        ...selectedPlot,
        crop_type: updated.crop_type,
        crop_variety: updated.crop_variety,
        planting_date: updated.planting_date,
        soil_ph: updated.soil_ph,
        irrigation_type: updated.irrigation_type,
      };

      setSelectedPlot(mergedPlot);
      setPlots((prev) => prev.map((p) => (p.id === mergedPlot.id ? mergedPlot : p)));

      // Refetch growth phenology
      if (selectedFarmId) {
        await loadFarmWeatherAndGrowth(selectedFarmId);
      }

      setSaveSuccessMsg('Plot agriculture updated & phenology recalculated!');
      setTimeout(() => setSaveSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Failed to save plot agriculture', err);
      setError('Failed to update plot agriculture parameters.');
    } finally {
      setIsSavingAgri(false);
    }
  };

  // Execute What-If Scenario simulation
  const handleSimulate = () => {
    const plotName = selectedPlot ? selectedPlot.name : 'Selected Field';
    const area = selectedPlot ? selectedPlot.area_acres : 2.5;
    const estYieldQuintals = (
      area *
      (simAlternative === 'Maize'
        ? 18.5
        : simAlternative === 'Soybean'
        ? 11.2
        : simAlternative === 'Wheat'
        ? 16
        : 8.5)
    ).toFixed(1);
    const estNetReturnINR = (area * 15800 * (simWater / 100)).toLocaleString('en-IN');
    const waterConsLiters = Math.round(
      area * 38000 * ((100 - simWater) / 100)
    ).toLocaleString('en-IN');

    setSimResult(
      `Scenario for ${plotName} (${area} ac): Shifting to ${simAlternative} with ${simWater}% water allocation yields ~${estYieldQuintals} qtl, generating ₹${estNetReturnINR} estimated net return with ${waterConsLiters} L water conserved.`
    );
  };

  const activeFarm = farms.find((f) => f.id === selectedFarmId);
  const totalAcreage = plots.reduce((acc, p) => acc + (Number(p.area_acres) || 0), 0);

  const handleCorrectFarmGpsToMudhol = async () => {
    if (!activeFarm) return;
    try {
      const updated = await farmApi.updateFarm(activeFarm.id, {
        latitude: 16.3400,
        longitude: 75.2800,
        location_name: activeFarm.location_name || 'Mudhol, Bagalkot, Karnataka',
      });
      setFarms((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      await loadFarmWeatherAndGrowth(updated.id);
    } catch (err) {
      console.error('Failed to update farm GPS coordinates:', err);
    }
  };

  return (
    <div className="space-y-4 pb-12 max-w-[1700px] mx-auto">
      {/* 1. TOP HEADER: Telemetry & Farm Selector */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-forest-900 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
            3D
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700">
                Precision Ag Workstation · Data-Driven Digital Twin
              </span>
              <StatusBadge status={isDemoMode ? 'demo' : 'live'} />
              {isLoadingWeather ? (
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-slate-50 text-slate-600 border border-slate-200">
                  <Loader2 className="w-2.5 h-2.5 animate-spin text-emerald-600" />
                  Updating Telemetry...
                </span>
              ) : farmWeather ? (
                <>
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-sky-50 text-sky-800 border border-sky-200">
                    <CloudSun className="w-2.5 h-2.5 text-sky-600" />
                    {farmWeather.is_fallback ? 'Regional Climate Model' : 'Open-Meteo High-Resolution'}
                  </span>
                  {farmWeather.current.precipitation_mm > 0.1 || /rain|drizzle|shower/i.test(farmWeather.current.condition) ? (
                    <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-sky-100 text-sky-900 border border-sky-300">
                      <Droplets className="w-2.5 h-2.5 text-sky-600 animate-pulse" />
                      3D Environment: Rain Particles & Wet Soil Active
                    </span>
                  ) : (
                    <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-50 text-amber-900 border border-amber-200">
                      <CloudSun className="w-2.5 h-2.5 text-amber-600" />
                      3D Environment: Realistic Sky & Sunlight Active
                    </span>
                  )}
                </>
              ) : null}
            </div>
            <h2 className="text-lg font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
              <span>{activeFarm ? activeFarm.name : 'AgriMind 3D Digital Twin'}</span>
              {activeFarm?.location_name && (
                <span className="text-xs font-normal text-slate-500 hidden sm:inline flex items-center gap-0.5">
                  <MapPin className="w-3 h-3 text-slate-400" />
                  {activeFarm.location_name}
                </span>
              )}
            </h2>
          </div>
        </div>

        {/* Header Right Controls */}
        <div className="flex flex-wrap items-center gap-2.5">
          {farms.length > 0 && (
            <div className="flex items-center gap-2">
              <select
                value={selectedFarmId || ''}
                onChange={(e) => handleSelectFarm(e.target.value)}
                className="px-3 py-1.5 border border-slate-300 rounded-xl text-xs font-bold bg-slate-50 text-slate-800 shadow-xs focus:ring-1 focus:ring-emerald-500 focus:outline-none"
              >
                {farms.map((farm) => (
                  <option key={farm.id} value={farm.id}>
                    {farm.name} (
                    {farm.total_area
                      ? `${farm.total_area} ${farm.area_unit || 'ac'}`
                      : `${farm.total_acres} ac`}
                    )
                  </option>
                ))}
              </select>
            </div>
          )}

          <Link
            to="/farm-setup"
            className="px-3.5 py-1.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-xs flex items-center gap-1.5 transition-colors"
          >
            <Plus className="w-3.5 h-3.5" /> Setup Farm
          </Link>
        </div>
      </div>

      {/* Location Inconsistency Warning Banner with Verified One-Click Correction */}
      {activeFarm && activeFarm.is_location_consistent === false && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-300 text-amber-900 text-xs flex flex-col md:flex-row md:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong className="font-bold text-amber-950 block">GPS Coordinates Inconsistency Detected:</strong>
              <span className="text-amber-800 leading-relaxed text-[11px]">
                {activeFarm.location_inconsistency_note || `Farm location is "${activeFarm.location_name}", but stored GPS is (${activeFarm.latitude}° N, ${activeFarm.longitude}° E) near Nashik, Maharashtra.`}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCorrectFarmGpsToMudhol}
              className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs rounded-xl transition-colors shadow-xs"
            >
              Set Verified Mudhol GPS (16.3400° N, 75.2800° E)
            </button>
            <Link
              to="/farm-setup"
              className="px-3 py-1.5 bg-white border border-amber-300 text-amber-900 hover:bg-amber-50 font-semibold text-xs rounded-xl transition-colors"
            >
              Manual Settings
            </Link>
          </div>
        </div>
      )}

      {/* 2. REAL WEATHER & AGRONOMIC INSIGHTS BAR */}
      {farmWeather && (
        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-3.5 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            {/* Live Weather Metrics */}
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
                <Thermometer className="w-4 h-4 text-rose-500" />
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Temperature</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {farmWeather.current.temperature.toFixed(1)}°C
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
                <Droplets className="w-4 h-4 text-sky-500" />
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Humidity</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {farmWeather.current.humidity_pct}%
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
                <Wind className="w-4 h-4 text-teal-500" />
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Wind</span>
                  <span className="font-extrabold text-slate-900 text-sm">
                    {farmWeather.current.wind_speed_kmh} km/h
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2 pr-3 border-r border-slate-200">
                <CloudSun className="w-4 h-4 text-amber-500" />
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Weather</span>
                  <span className="font-extrabold text-slate-900">
                    {farmWeather.current.condition}
                  </span>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div>
                  <span className="text-[10px] text-slate-400 block font-semibold">Rain (24h)</span>
                  <span className="font-extrabold text-slate-900">
                    {farmWeather.current.precipitation_mm} mm
                  </span>
                </div>
              </div>
            </div>

            {/* Weather Attribution & Toggle 7-Day Forecast */}
            <div className="flex items-center gap-2 self-start lg:self-center">
              <span className="text-[10px] text-slate-400 italic">
                Source: {farmWeather.data_source}
              </span>
              <button
                type="button"
                onClick={() => setShowForecastStrip((prev) => !prev)}
                className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 transition-colors"
              >
                {showForecastStrip ? 'Hide Forecast' : '7-Day Forecast'}
              </button>
            </div>
          </div>

          {/* 7-Day Forecast Mini-Strip */}
          {showForecastStrip && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-7 gap-2 pt-2 border-t border-slate-100">
              {farmWeather.forecast_days.map((day) => (
                <div
                  key={day.date}
                  className="p-2 rounded-xl bg-slate-50 border border-slate-200/80 text-center space-y-0.5"
                >
                  <div className="text-[10px] font-bold text-slate-600">
                    {new Date(day.date).toLocaleDateString('en-IN', {
                      weekday: 'short',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </div>
                  <div className="text-xs font-extrabold text-slate-900">
                    {day.temperature_max.toFixed(0)}° / {day.temperature_min.toFixed(0)}°
                  </div>
                  <div className="text-[9px] text-sky-600 font-semibold">
                    {day.precipitation_mm > 0 ? `${day.precipitation_mm} mm` : 'Dry'}
                  </div>
                  <div className="text-[9px] text-slate-500 truncate">{day.weather_condition}</div>
                </div>
              ))}
            </div>
          )}

          {/* Agronomic Weather Advisories (if available) */}
          {activePlotPrediction?.agronomic_insights &&
            activePlotPrediction.agronomic_insights.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-2 border-t border-slate-100">
                {activePlotPrediction.agronomic_insights.slice(0, 2).map((ins, idx) => (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border flex items-start gap-2 text-xs ${
                      ins.severity === 'warning'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : ins.severity === 'caution'
                        ? 'bg-orange-50 border-orange-200 text-orange-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-950'
                    }`}
                  >
                    <ShieldAlert
                      className={`w-4 h-4 shrink-0 mt-0.5 ${
                        ins.severity === 'warning'
                          ? 'text-amber-600'
                          : ins.severity === 'caution'
                          ? 'text-orange-600'
                          : 'text-emerald-600'
                      }`}
                    />
                    <div>
                      <div className="font-bold text-[11px] leading-snug">{ins.title}</div>
                      <div className="text-[10px] text-slate-600 leading-snug mt-0.5">
                        {ins.description}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
        </div>
      )}

      {/* Demo Mode Notice */}
      {isDemoMode && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <strong>Procedural Demo Geometry Active:</strong> No farms found in your PostgreSQL
              database. Go to Farm Setup to create your permanent farm profile.
            </div>
          </div>
          <Link
            to="/farm-setup"
            className="px-3 py-1 bg-amber-700 hover:bg-amber-800 text-white font-bold text-xs rounded-lg transition-colors shrink-0"
          >
            Create Farm
          </Link>
        </div>
      )}

      {error && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* 3. MAIN WORKSTATION: Left Panel + Dominant 3D Viewport + Right Inspector */}
      <div className="relative flex flex-col lg:flex-row gap-4 min-h-[620px]">
        {/* COLLAPSIBLE LEFT PANEL: Farm Directory & KPIs */}
        <div
          className={`transition-all duration-300 flex flex-col shrink-0 ${
            isLeftDrawerOpen ? 'w-full lg:w-72' : 'w-full lg:w-12'
          }`}
        >
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs h-full flex flex-col overflow-hidden">
            {/* Panel Header */}
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              {isLeftDrawerOpen ? (
                <div className="flex items-center gap-2">
                  <Layers className="w-4 h-4 text-forest-700" />
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Farm Directory
                  </span>
                </div>
              ) : (
                <Layers className="w-4 h-4 text-forest-700 mx-auto" />
              )}
              <button
                type="button"
                onClick={() => setIsLeftDrawerOpen((prev) => !prev)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
                title={isLeftDrawerOpen ? 'Collapse Directory' : 'Expand Directory'}
              >
                {isLeftDrawerOpen ? (
                  <ChevronLeft className="w-4 h-4" />
                ) : (
                  <ChevronRight className="w-4 h-4" />
                )}
              </button>
            </div>

            {/* Panel Body */}
            {isLeftDrawerOpen && (
              <div className="p-4 space-y-4 flex-1 overflow-y-auto text-xs">
                {/* Farm High-Level KPIs */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 font-semibold block">Total Area</span>
                    <span className="text-sm font-extrabold text-slate-900">
                      {totalAcreage.toFixed(1)} ac
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200/70">
                    <span className="text-[10px] text-slate-500 font-semibold block">
                      Plot Parcels
                    </span>
                    <span className="text-sm font-extrabold text-emerald-700">
                      {plots.length} Parcels
                    </span>
                  </div>
                </div>

                {/* Plot List */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 uppercase tracking-wider">
                    <span>Parcels ({plots.length})</span>
                    {activeFarm && !isDemoMode && (
                      <button
                        type="button"
                        onClick={handleAutoArrange}
                        disabled={isAutoArranging}
                        title="Auto-Arrange fields into collision-free layout"
                        className="text-[10px] text-amber-700 hover:text-amber-800 font-semibold flex items-center gap-1 hover:underline disabled:opacity-50"
                      >
                        <Sparkles className="w-3 h-3 text-amber-600" />
                        {isAutoArranging ? 'Arranging...' : 'Auto-Arrange'}
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-[380px] overflow-y-auto pr-1">
                    {plots.map((p) => {
                      const isSelected = selectedPlot?.id === p.id;
                      const pred = farmGrowth[p.id];
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => handleSelectPlot(p)}
                          className={`w-full p-2.5 rounded-xl border text-left transition-all flex items-center justify-between ${
                            isSelected
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-950 font-bold shadow-xs'
                              : 'border-slate-200/80 hover:border-slate-300 text-slate-700 bg-white hover:bg-slate-50/70'
                          }`}
                        >
                          <div className="min-w-0 pr-2">
                            <div className="text-xs truncate font-bold text-slate-900">{p.name}</div>
                            <div className="text-[10px] text-slate-500 flex items-center gap-1.5 mt-0.5">
                              <span className="font-semibold text-emerald-800">
                                {p.crop_type || 'Maize'}
                              </span>
                              <span>•</span>
                              <span>{p.area_acres} ac</span>
                            </div>
                            {pred && (
                              <div className="text-[9px] text-slate-400 font-medium">
                                {p.planting_date && pred.has_real_planting_date !== false
                                  ? `GDD: ${pred.thermal_parameters.accumulated_gdd} / ${pred.thermal_parameters.required_maturity_gdd}`
                                  : 'Growth Estimate Unavailable'}
                              </div>
                            )}
                          </div>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[9px] font-bold shrink-0 ${
                              isSelected
                                ? 'bg-emerald-600 text-white'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {pred ? pred.visual_3d_stage : p.growth_stage || 'Veg'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* CENTER: Dominant 3D WebGL Canvas + Growth Timeline Scrubber */}
        <div className="flex-1 min-h-[520px] lg:min-h-[640px] flex flex-col gap-3">
          {isLoading ? (
            <div className="w-full flex-1 min-h-[500px] rounded-2xl bg-slate-900 flex flex-col items-center justify-center text-slate-400 gap-3 border border-slate-800 shadow-inner">
              <Loader2 className="w-8 h-8 animate-spin text-emerald-400" />
              <span className="text-xs font-semibold">
                Initializing High-Fidelity 3D Farm Environment...
              </span>
            </div>
          ) : (
            <div className="w-full flex-1 rounded-2xl overflow-hidden relative shadow-lg border border-slate-200/90">
              <FarmScene
                plots={plots}
                selectedPlotId={selectedPlot?.id || null}
                onSelectPlot={handleSelectPlot}
                farmName={activeFarm ? activeFarm.name : 'AgriMind Digital Twin'}
                farmId={activeFarm?.id}
                currentFarm={activeFarm}
                isDemoMode={isDemoMode}
                timelineStageOverride={timelineStageOverride}
                cropPredictions={farmGrowth}
                irrigationRecommendations={farmIrrigation}
                activeEquipment={activeEquipment}
                weather={farmWeather}
                onPlotsUpdated={(updatedPlots) => setPlots(updatedPlots)}
              />
            </div>
          )}

          {/* 4. DATA-DRIVEN CROP GROWTH TIMELINE SCRUBBER (Step 9) */}
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-emerald-600" />
                <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                  Interactive Crop Growth Timeline
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                    isTimelineScrubbing
                      ? 'bg-amber-100 text-amber-900 border border-amber-300 animate-pulse'
                      : 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                  }`}
                >
                  {isTimelineScrubbing
                    ? `Simulated Stage: ${timelineStageOverride || 'Vegetative'}`
                    : `Active Stage: ${activePlotPrediction?.visual_3d_stage || 'Current Day'}`}
                </span>
              </div>

              <div className="flex items-center gap-2">
                {isTimelineScrubbing ? (
                  <button
                    type="button"
                    onClick={() => {
                      setIsTimelineScrubbing(false);
                      if (activePlotPrediction) {
                        setTimelineDay(activePlotPrediction.days_after_planting);
                      }
                    }}
                    className="px-2.5 py-1 text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg flex items-center gap-1 transition-colors"
                  >
                    <RotateCcw className="w-3 h-3" /> Reset to Real Date
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 font-medium">
                    Showing actual field stage based on planting date & weather
                  </span>
                )}
              </div>
            </div>

            {/* Scrubber Range Slider */}
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600">
                  Day 0 (Planting)
                </span>
                <span className="font-extrabold text-emerald-700 text-sm">
                  Day {timelineDay} of Crop Cycle
                  {activePlotPrediction && (
                    <span className="text-slate-500 font-normal text-xs ml-2">
                      ({activePlotPrediction.current_growth_stage})
                    </span>
                  )}
                </span>
                <span className="font-semibold text-slate-600">
                  Harvest (~Day 120)
                </span>
              </div>

              <input
                type="range"
                min="0"
                max="135"
                step="1"
                value={timelineDay}
                onChange={(e) => {
                  setTimelineDay(Number(e.target.value));
                  setIsTimelineScrubbing(true);
                }}
                className="w-full accent-emerald-600 cursor-pointer h-2 bg-slate-200 rounded-lg"
              />

              {/* Phenological Stage Markers */}
              <div className="grid grid-cols-5 text-[10px] font-bold text-slate-500 pt-1 text-center">
                <span className={timelineDay < 8 ? 'text-emerald-700 underline font-extrabold' : ''}>
                  Preparation
                </span>
                <span
                  className={
                    timelineDay >= 8 && timelineDay < 25 ? 'text-emerald-700 underline font-extrabold' : ''
                  }
                >
                  Seedling
                </span>
                <span
                  className={
                    timelineDay >= 25 && timelineDay < 65 ? 'text-emerald-700 underline font-extrabold' : ''
                  }
                >
                  Vegetative
                </span>
                <span
                  className={
                    timelineDay >= 65 && timelineDay < 95 ? 'text-emerald-700 underline font-extrabold' : ''
                  }
                >
                  Flowering
                </span>
                <span
                  className={
                    timelineDay >= 95 ? 'text-emerald-700 underline font-extrabold' : ''
                  }
                >
                  Maturity / Harvest
                </span>
              </div>

              {/* Data Tier Attribution for Timeline */}
              <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100">
                <span className="flex items-center gap-1 font-medium">
                  Timeline Mode:{' '}
                  <strong
                    className={
                      timelineDay < (activePlotPrediction?.days_after_planting || 35)
                        ? 'text-sky-700 font-bold'
                        : timelineDay === (activePlotPrediction?.days_after_planting || 35)
                        ? 'text-emerald-700 font-bold'
                        : timelineDay <= (activePlotPrediction?.days_after_planting || 35) + 7
                        ? 'text-amber-700 font-bold'
                        : 'text-purple-700 font-bold'
                    }
                  >
                    {timelineDay < (activePlotPrediction?.days_after_planting || 35)
                      ? 'Historical Observed Stage'
                      : timelineDay === (activePlotPrediction?.days_after_planting || 35)
                      ? 'Current Observed Field Stage (Today)'
                      : timelineDay <= (activePlotPrediction?.days_after_planting || 35) + 7
                      ? 'Short-Term Forecast Stage (Next 7 Days)'
                      : 'Projected Phenology Stage (To Maturity)'}
                  </strong>
                </span>

                {activePlotPrediction?.thermal_parameters && (
                  <span className="text-[10px] text-slate-400">
                    Hist Archive: <strong>{activePlotPrediction.thermal_parameters.historical_gdd || 0}°C-d</strong> · 7D Forecast: <strong>+{activePlotPrediction.thermal_parameters.forecast_7d_gdd || 0}°C-d</strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* COLLAPSIBLE RIGHT PANEL: Plot Inspector & Precision Ag Telemetry */}
        <div
          className={`transition-all duration-300 flex flex-col shrink-0 ${
            isRightDrawerOpen ? 'w-full lg:w-88' : 'w-full lg:w-12'
          }`}
        >
          <div className="bg-white rounded-2xl border border-slate-200/90 shadow-xs h-full flex flex-col overflow-hidden">
            {/* Inspector Header */}
            <div className="p-3.5 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
              <button
                type="button"
                onClick={() => setIsRightDrawerOpen((prev) => !prev)}
                className="p-1 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-200/60 transition-colors"
                title={isRightDrawerOpen ? 'Collapse Inspector' : 'Expand Inspector'}
              >
                {isRightDrawerOpen ? (
                  <ChevronRight className="w-4 h-4" />
                ) : (
                  <ChevronLeft className="w-4 h-4" />
                )}
              </button>

              {isRightDrawerOpen ? (
                <div className="flex items-center gap-2">
                  <Activity className="w-4 h-4 text-emerald-600" />
                  <span className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                    Plot Phenology Inspector
                  </span>
                </div>
              ) : (
                <Activity className="w-4 h-4 text-emerald-600 mx-auto" />
              )}
            </div>

            {/* Inspector Body */}
            {isRightDrawerOpen && (
              <div className="p-4 space-y-4 flex-1 overflow-y-auto text-xs">
                {selectedPlot ? (
                  <div className="space-y-4">
                    {/* Selected Plot Identity Card */}
                    <div className="p-3.5 rounded-xl bg-forest-900 text-white space-y-2 shadow-xs">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] uppercase font-bold text-emerald-300">
                          Active Field Parcel
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 text-[10px] font-bold border border-emerald-500/30">
                          {selectedPlot.status}
                        </span>
                      </div>
                      <div className="text-base font-extrabold text-white">
                        {selectedPlot.name}
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-[11px] pt-1 border-t border-white/10 text-slate-300">
                        <div>
                          Acreage: <strong className="text-white">{selectedPlot.area_acres} ac</strong>
                        </div>
                        <div>
                          Soil:{' '}
                          <strong className="text-white">
                            {selectedPlot.soil_type?.split(' ')[0] || 'Loam'}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Smart Irrigation Status & Water Balance Summary */}
                    {farmIrrigation[selectedPlot.id] && (
                      <div className="p-3 rounded-xl bg-blue-50/70 border border-blue-200/80 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1">
                            <Droplets className="w-3.5 h-3.5 text-blue-600" /> Smart Irrigation
                          </span>
                          <span
                            className={`text-[9px] px-2 py-0.5 rounded-full font-bold ${
                              farmIrrigation[selectedPlot.id].status === 'IRRIGATION_REQUIRED'
                                ? 'bg-red-100 text-red-800 border border-red-300'
                                : farmIrrigation[selectedPlot.id].status === 'RAINFALL_EXPECTED'
                                ? 'bg-blue-100 text-blue-800 border border-blue-300'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            }`}
                          >
                            {farmIrrigation[selectedPlot.id].status === 'IRRIGATION_REQUIRED'
                              ? 'NEEDS WATER'
                              : farmIrrigation[selectedPlot.id].status === 'RAINFALL_EXPECTED'
                              ? 'RAIN HOLD'
                              : 'OPTIMAL'}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-700">
                          <div>
                            Volume Needed:{' '}
                            <strong className="text-blue-950 font-bold">
                              {Math.round(farmIrrigation[selectedPlot.id].gross_irrigation_req_litres).toLocaleString()} L
                            </strong>
                          </div>
                          <div>
                            Depletion Dr:{' '}
                            <strong className="text-slate-900">
                              {farmIrrigation[selectedPlot.id].current_depletion_mm} mm
                            </strong>
                          </div>
                        </div>

                        <div className="pt-1 flex items-center justify-between border-t border-blue-100">
                          <span className="text-[10px] text-blue-700">
                            {farmIrrigation[selectedPlot.id].recommended_timing.split(' ')[0]} {farmIrrigation[selectedPlot.id].recommended_timing.split(' ')[1] || 'Cycle'}
                          </span>
                          <Link
                            to="/smart-irrigation"
                            className="text-[10px] font-bold text-blue-700 hover:text-blue-900 flex items-center gap-0.5"
                          >
                            <span>Open Smart Irrigation</span>
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        </div>
                      </div>
                    )}

                    {/* Scientific GDD Phenology Progress Card */}
                    {activePlotPrediction && (
                      selectedPlot?.planting_date && activePlotPrediction.has_real_planting_date !== false ? (
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1">
                              <Sprout className="w-3.5 h-3.5 text-emerald-600" /> Thermal Progress towards Target Maturity (GDD)
                            </span>
                            <span className="text-[10px] font-extrabold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                              {activePlotPrediction.growth_progress_pct}%
                            </span>
                          </div>
                          <p className="text-[9px] text-slate-500 italic">
                            Heat unit accumulation, not confirmed physical harvest.
                          </p>

                          <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden">
                            <div
                              className="bg-emerald-600 h-2 rounded-full transition-all duration-500"
                              style={{ width: `${activePlotPrediction.growth_progress_pct}%` }}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-600 pt-1">
                            <div>
                              Accumulated GDD:{' '}
                              <strong className="text-slate-900">
                                {activePlotPrediction.thermal_parameters.accumulated_gdd}°C-d
                              </strong>
                            </div>
                            <div>
                              Target Maturity:{' '}
                              <strong className="text-slate-900">
                                {activePlotPrediction.thermal_parameters.required_maturity_gdd}°C-d
                              </strong>
                            </div>
                            <div>
                              Days Elapsed:{' '}
                              <strong className="text-slate-900">
                                {activePlotPrediction.days_after_planting} days
                              </strong>
                            </div>
                            <div>
                              Harvest Window:{' '}
                              <strong className="text-slate-900">
                                {new Date(
                                  activePlotPrediction.harvest_window.start_date
                                ).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' })}
                              </strong>
                            </div>
                          </div>

                          {/* Data-Source & Confidence Attribution */}
                          <div className="pt-2 border-t border-slate-200/80 space-y-1">
                            <div className="text-[9px] text-slate-500 flex items-center justify-between">
                              <span>Historical Telemetry:</span>
                              <span className="font-bold text-slate-800">
                                {activePlotPrediction.thermal_parameters.historical_days_analyzed || activePlotPrediction.days_after_planting} Days (Archive API)
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-500 flex items-center justify-between">
                              <span>Forecast GDD (7D):</span>
                              <span className="font-bold text-emerald-700">
                                +{activePlotPrediction.thermal_parameters.forecast_7d_gdd || 0}°C-d
                              </span>
                            </div>
                            <div className="text-[9px] text-slate-500 flex items-center justify-between">
                              <span>Model Confidence:</span>
                              <span className="font-bold text-sky-800">
                                {activePlotPrediction.data_sources?.confidence_tier?.includes('HIGH') ? 'High (Satellite Validated)' : 'Estimated'}
                              </span>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1">
                              <Sprout className="w-3.5 h-3.5 text-amber-700" /> Thermal Time (GDD)
                            </span>
                            <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                              Growth Estimate Unavailable
                            </span>
                          </div>
                          <p className="text-[11px] text-amber-800 leading-relaxed">
                            Sowing date is not recorded for this plot. To calculate cumulative thermal GDD accumulation and phenological milestones, please set the planting date in Agricultural Configuration below.
                          </p>
                        </div>
                      )
                    )}

                    {/* Plot Agriculture Parameters Editor */}
                    <div className="space-y-3 p-3.5 rounded-xl bg-white border border-slate-200/90 shadow-2xs">
                      <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-emerald-700" /> Agricultural Configuration
                      </div>

                      {saveSuccessMsg && (
                        <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-[10px] flex items-center gap-1.5">
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                          <span>{saveSuccessMsg}</span>
                        </div>
                      )}

                      <div className="space-y-2.5">
                        <div>
                          <label className="text-[10px] text-slate-600 font-bold block mb-1">
                            Crop Type
                          </label>
                          <select
                            value={editCropType}
                            onChange={(e) => setEditCropType(e.target.value as CropType)}
                            className="w-full p-2 border border-slate-300 rounded-lg text-xs font-semibold bg-white text-slate-800 focus:ring-1 focus:ring-emerald-500"
                          >
                            {CROP_OPTIONS.map((c) => (
                              <option key={c} value={c}>
                                {c}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-600 font-bold block mb-1">
                            Crop Variety / Hybrid
                          </label>
                          <input
                            type="text"
                            value={editVariety}
                            onChange={(e) => setEditVariety(e.target.value)}
                            placeholder="e.g. Pioneer 3396, HD-2967"
                            className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        <div>
                          <label className="text-[10px] text-slate-600 font-bold block mb-1">
                            Planting Date
                          </label>
                          <input
                            type="date"
                            value={editPlantingDate}
                            onChange={(e) => setEditPlantingDate(e.target.value)}
                            className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 focus:ring-1 focus:ring-emerald-500"
                          />
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                          <div>
                            <label className="text-[10px] text-slate-600 font-bold block mb-1">
                              Soil pH
                            </label>
                            <input
                              type="number"
                              step="0.1"
                              min="4.0"
                              max="9.5"
                              value={editSoilPh}
                              onChange={(e) => setEditSoilPh(Number(e.target.value))}
                              className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 focus:ring-1 focus:ring-emerald-500"
                            />
                          </div>

                          <div>
                            <label className="text-[10px] text-slate-600 font-bold block mb-1">
                              Irrigation
                            </label>
                            <select
                              value={editIrrigation}
                              onChange={(e) => setEditIrrigation(e.target.value)}
                              className="w-full p-2 border border-slate-300 rounded-lg text-xs bg-white text-slate-800 focus:ring-1 focus:ring-emerald-500"
                            >
                              {IRRIGATION_OPTIONS.map((opt) => (
                                <option key={opt} value={opt}>
                                  {opt}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleSaveAgriculturalParameters}
                          disabled={isSavingAgri}
                          className="w-full py-2 bg-emerald-700 hover:bg-emerald-800 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1.5 shadow-xs transition-colors disabled:opacity-50"
                        >
                          {isSavingAgri ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" /> Saving...
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5" /> Save & Recalculate Phenology
                            </>
                          )}
                        </button>
                      </div>
                    </div>

                    {/* What-If Simulator Action */}
                    <div className="p-3.5 rounded-xl border border-slate-200 space-y-3 bg-white">
                      <div className="flex items-center justify-between">
                        <div className="text-[11px] font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                          <Sliders className="w-3.5 h-3.5 text-emerald-700" /> What-If Simulator
                        </div>
                        <Link
                          to="/what-if"
                          className="text-[10px] font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-0.5"
                        >
                          Full Workbench <ExternalLink className="w-3 h-3" />
                        </Link>
                      </div>

                      <div className="space-y-2">
                        <div>
                          <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">
                            Crop Alternative
                          </label>
                          <select
                            value={simAlternative}
                            onChange={(e) => setSimAlternative(e.target.value as CropType)}
                            className="w-full p-1.5 border border-slate-300 rounded text-xs bg-white"
                          >
                            <option value="Maize">Maize (HQPM-1)</option>
                            <option value="Soybean">Soybean (JS-335)</option>
                            <option value="Wheat">Wheat (GW-496)</option>
                            <option value="Cotton">Cotton (Bt Cotton)</option>
                          </select>
                        </div>

                        <div>
                          <div className="flex justify-between text-[10px] text-slate-500 mb-0.5">
                            <span>Water Allocation</span>
                            <span className="font-bold">{simWater}%</span>
                          </div>
                          <input
                            type="range"
                            min="40"
                            max="120"
                            value={simWater}
                            onChange={(e) => setSimWater(Number(e.target.value))}
                            className="w-full accent-emerald-600"
                          />
                        </div>

                        <button
                          type="button"
                          onClick={handleSimulate}
                          className="w-full py-1.5 bg-forest-900 hover:bg-forest-950 text-white font-bold rounded-lg text-xs flex items-center justify-center gap-1 shadow-xs transition-colors"
                        >
                          <Play className="w-3 h-3" /> Simulate
                        </button>

                        {simResult && (
                          <div className="p-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-950 text-[10px] leading-relaxed">
                            <div className="font-bold flex items-center gap-1 text-emerald-800 mb-0.5">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Projection Result
                            </div>
                            {simResult}
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="p-8 text-center text-slate-500 space-y-2">
                    <Sprout className="w-8 h-8 text-slate-300 mx-auto" />
                    <div className="text-xs font-bold text-slate-700">No Parcel Selected</div>
                    <p className="text-[11px] text-slate-400">
                      Click any plot in the 3D scene or select from the directory to inspect soil,
                      crops, and phenology.
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
