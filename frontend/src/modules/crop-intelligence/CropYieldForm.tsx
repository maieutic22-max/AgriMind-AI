import React, { useState, useEffect } from 'react';
import {
  TrendingUp,
  Calendar,
  CloudRain,
  FlaskConical,
  Bug,
  Sparkles,
  Loader2,
  AlertCircle,
  HelpCircle,
  SlidersHorizontal,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Navigation,
  Compass
} from 'lucide-react';
import {
  CropYieldPredictRequest,
  SupportedFeaturesResponse
} from '../../types/yield';
import { yieldApi } from '../../services/yieldApi';
import {
  detectCurrentLocation,
  LocationDetectionResult,
  CANONICAL_YIELD_STATES
} from '../../services/locationService';

interface CropYieldFormProps {
  onSubmit: (data: CropYieldPredictRequest) => Promise<void>;
  isLoading: boolean;
  error?: string | null;
  onLocationDetected?: (locationLabel: string | null) => void;
}

interface YieldPreset {
  name: string;
  badge: string;
  data: {
    crop: string;
    state: string;
    season: string;
    crop_year: string;
    annual_rainfall: string;
    fertilizer_rate_kg_ha: string;
    pesticide_rate_kg_ha: string;
  };
}

const YIELD_PRESETS: YieldPreset[] = [
  {
    name: 'West Bengal Kharif Wetland Rice',
    badge: 'High-Rain Staple',
    data: {
      crop: 'Rice',
      state: 'West Bengal',
      season: 'Kharif',
      crop_year: '2024',
      annual_rainfall: '1750',
      fertilizer_rate_kg_ha: '145',
      pesticide_rate_kg_ha: '0.28'
    }
  },
  {
    name: 'Punjab Irrigated Rabi Wheat',
    badge: 'Intensive Cereal',
    data: {
      crop: 'Wheat',
      state: 'Punjab',
      season: 'Rabi',
      crop_year: '2024',
      annual_rainfall: '650',
      fertilizer_rate_kg_ha: '180',
      pesticide_rate_kg_ha: '0.35'
    }
  },
  {
    name: 'Uttar Pradesh Commercial Sugarcane',
    badge: 'Heavy Biomass Cash Crop',
    data: {
      crop: 'Sugarcane',
      state: 'Uttar Pradesh',
      season: 'Whole Year',
      crop_year: '2024',
      annual_rainfall: '1100',
      fertilizer_rate_kg_ha: '190',
      pesticide_rate_kg_ha: '0.32'
    }
  },
  {
    name: 'Maharashtra Semi-Arid Cotton',
    badge: 'Vertisol Fiber Crop',
    data: {
      crop: 'Cotton',
      state: 'Maharashtra',
      season: 'Kharif',
      crop_year: '2024',
      annual_rainfall: '850',
      fertilizer_rate_kg_ha: '135',
      pesticide_rate_kg_ha: '0.30'
    }
  },
  {
    name: 'Madhya Pradesh Rabi Gram (Chickpea)',
    badge: 'Dryland Pulse Legume',
    data: {
      crop: 'Gram (Chickpea)',
      state: 'Madhya Pradesh',
      season: 'Rabi',
      crop_year: '2024',
      annual_rainfall: '800',
      fertilizer_rate_kg_ha: '120',
      pesticide_rate_kg_ha: '0.20'
    }
  }
];

export const CropYieldForm: React.FC<CropYieldFormProps> = ({
  onSubmit,
  isLoading,
  error,
  onLocationDetected
}) => {
  // Dynamic metadata from backend
  const [metadata, setMetadata] = useState<SupportedFeaturesResponse | null>(null);
  const [isLoadingMeta, setIsLoadingMeta] = useState<boolean>(true);
  const [metaError, setMetaError] = useState<string | null>(null);

  // Form Fields State
  const [crop, setCrop] = useState<string>('Rice');
  const [state, setState] = useState<string>('West Bengal');
  const [season, setSeason] = useState<string>('Kharif');
  const [cropYear, setCropYear] = useState<string>('2024');
  const [annualRainfall, setAnnualRainfall] = useState<string>('1750');
  const [fertilizerRate, setFertilizerRate] = useState<string>('145');
  const [pesticideRate, setPesticideRate] = useState<string>('0.28');

  // Client Validation Errors
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Geolocation & Administrative Location Detection State
  const [isDetectingLocation, setIsDetectingLocation] = useState<boolean>(false);
  const [detectedLocationLabel, setDetectedLocationLabel] = useState<string | null>(null);
  const [locationStatus, setLocationStatus] = useState<{
    type: 'success' | 'warning' | 'error' | 'info';
    message: string;
  } | null>(null);

  // Fetch supported metadata from backend API on mount
  useEffect(() => {
    let isMounted = true;
    const fetchMetadata = async () => {
      setIsLoadingMeta(true);
      setMetaError(null);
      try {
        const data = await yieldApi.getSupportedFeatures();
        if (isMounted) {
          setMetadata(data);
          // Set defaults if current not in lists
          if (data.crops.length > 0 && !data.crops.includes(crop)) {
            setCrop(data.crops[0]);
          }
          if (data.states.length > 0 && !data.states.includes(state)) {
            setState(data.states[0]);
          }
        }
      } catch (err: any) {
        console.error('Failed to load supported yield features:', err);
        if (isMounted) {
          setMetaError('Unable to load supported crops from backend. Using standard defaults.');
        }
      } finally {
        if (isMounted) setIsLoadingMeta(false);
      }
    };

    fetchMetadata();
    return () => {
      isMounted = false;
    };
  }, []);

  const handleApplyPreset = (preset: YieldPreset) => {
    setCrop(preset.data.crop);
    setState(preset.data.state);
    setSeason(preset.data.season);
    setCropYear(preset.data.crop_year);
    setAnnualRainfall(preset.data.annual_rainfall);
    setFertilizerRate(preset.data.fertilizer_rate_kg_ha);
    setPesticideRate(preset.data.pesticide_rate_kg_ha);
    setValidationErrors({});
    setDetectedLocationLabel(null);
    setLocationStatus(null);
    onLocationDetected?.(null);
  };

  /**
   * Handle Browser Geolocation Auto-Detection
   */
  const handleDetectLocation = async () => {
    setIsDetectingLocation(true);
    setLocationStatus({
      type: 'info',
      message: 'Requesting device GPS coordinates & reverse-geocoding...'
    });

    const result: LocationDetectionResult = await detectCurrentLocation();
    setIsDetectingLocation(false);

    if (result.success) {
      if (result.isSupported && result.canonicalState) {
        setState(result.canonicalState);
        const label = result.district
          ? `${result.district}, ${result.canonicalState}`
          : result.canonicalState;
        setDetectedLocationLabel(label);
        setLocationStatus({
          type: 'success',
          message: result.message
        });
        onLocationDetected?.(label);
      } else {
        // Detected outside the 30 supported states
        setDetectedLocationLabel(null);
        setLocationStatus({
          type: 'warning',
          message: result.message
        });
        onLocationDetected?.(null);
      }
    } else {
      // Permission denied or failure
      setDetectedLocationLabel(null);
      setLocationStatus({
        type: 'error',
        message: result.message
      });
      onLocationDetected?.(null);
    }
  };

  // When user manually changes state dropdown, update status
  const handleStateChange = (newVal: string) => {
    setState(newVal);
    if (detectedLocationLabel) {
      setDetectedLocationLabel(null);
      setLocationStatus({
        type: 'info',
        message: `State manually overridden to ${newVal}.`
      });
      onLocationDetected?.(null);
    }
  };

  const validate = (): boolean => {
    const errs: Record<string, string> = {};

    if (!crop.trim()) errs.crop = 'Please select an agricultural crop.';
    if (!state.trim()) errs.state = 'Please select a state or union territory.';
    if (!season.trim()) errs.season = 'Please select a cropping season.';

    const yearNum = Number(cropYear);
    if (isNaN(yearNum) || yearNum < 1990 || yearNum > 2035) {
      errs.cropYear = 'Crop year must be between 1990 and 2035.';
    }

    const rainNum = Number(annualRainfall);
    if (isNaN(rainNum) || rainNum <= 0 || rainNum > 10000) {
      errs.annualRainfall = 'Annual rainfall must be between 1 and 10,000 mm.';
    }

    const fertNum = Number(fertilizerRate);
    if (isNaN(fertNum) || fertNum < 0 || fertNum > 1000) {
      errs.fertilizerRate = 'Fertilizer rate must be between 0 and 1,000 kg/ha.';
    }

    const pestNum = Number(pesticideRate);
    if (isNaN(pestNum) || pestNum < 0 || pestNum > 20) {
      errs.pesticideRate = 'Pesticide rate must be between 0.0 and 20.0 kg/ha.';
    }

    setValidationErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate() || isLoading) return;

    await onSubmit({
      crop,
      state,
      season,
      crop_year: Number(cropYear),
      annual_rainfall: Number(annualRainfall),
      fertilizer_rate_kg_ha: Number(fertilizerRate),
      pesticide_rate_kg_ha: Number(pesticideRate)
    });
  };

  const cropsList = metadata?.crops || [
    'Rice', 'Wheat', 'Maize', 'Sugarcane', 'Cotton', 'Potato',
    'Bajra (Pearl Millet)', 'Jowar (Sorghum)', 'Gram (Chickpea)',
    'Soyabean', 'Groundnut', 'Moong', 'Urad', 'Banana'
  ];

  const statesList = metadata?.states || CANONICAL_YIELD_STATES;

  const seasonsList = metadata?.seasons || [
    'Kharif', 'Rabi', 'Summer', 'Autumn', 'Winter', 'Whole Year'
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Form Header */}
      <div className="p-5 sm:p-6 border-b border-slate-100 bg-linear-to-r from-forest-50/50 via-white to-slate-50/30">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-xl bg-forest-600 text-white shadow-xs">
              <TrendingUp className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-slate-900 tracking-tight">
                Crop Yield Prediction Engine
              </h2>
              <p className="text-xs text-slate-500">
                Continuous harvest estimation (tonnes/ha) powered by leak-proof XGBoost Regression
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200/60 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              Trained on 19,398 Historical Records
            </span>
          </div>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
        {/* Error Messages */}
        {error && (
          <div className="p-4 rounded-xl bg-rose-50 border border-rose-200/80 text-rose-800 text-xs flex items-start gap-3 animate-in fade-in">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <span className="font-bold">Inference Error:</span>
              <p>{error}</p>
            </div>
          </div>
        )}

        {metaError && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>{metaError}</span>
          </div>
        )}

        {/* ------------------------------------------------------------- */}
        {/* SECTION 1: RAPID PRESET PROFILES */}
        {/* ------------------------------------------------------------- */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
              <SlidersHorizontal className="w-3.5 h-3.5 text-forest-600" />
              <span>Quick Agricultural Scenarios</span>
            </div>
            <span className="text-[10px] text-slate-400">Click to load empirical benchmark</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {YIELD_PRESETS.map((preset) => (
              <button
                key={preset.name}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className={`text-left px-3 py-1.5 rounded-lg border text-xs font-medium transition-all cursor-pointer ${
                  crop === preset.data.crop && state === preset.data.state
                    ? 'border-forest-600 bg-forest-50/80 text-forest-900 shadow-2xs font-bold'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                }`}
              >
                <div className="flex items-center gap-1.5">
                  <span>{preset.data.crop}</span>
                  <span className="text-[10px] text-slate-400">({preset.data.state})</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* SECTION 2: CROP & REGIONAL JURISDICTION WITH AUTO-LOCATION */}
        {/* ------------------------------------------------------------- */}
        <div className="space-y-3 p-4 rounded-xl bg-slate-50/70 border border-slate-200/70">
          {/* Location Detection Action Bar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/60 pb-3">
            <div className="flex items-center gap-2">
              <MapPin className="w-4 h-4 text-forest-600" />
              <div>
                <span className="text-xs font-bold text-slate-800">Regional Jurisdiction</span>
                <span className="text-[10px] text-slate-400 block sm:inline sm:ml-2">
                  (Supports 30 Indian States & Union Territories)
                </span>
              </div>
            </div>

            {/* Detect Location Button */}
            <button
              type="button"
              onClick={handleDetectLocation}
              disabled={isDetectingLocation}
              className="px-3.5 py-1.5 rounded-lg border border-forest-600/40 hover:border-forest-600 bg-white hover:bg-forest-50/60 text-forest-700 font-bold text-xs shadow-2xs transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {isDetectingLocation ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-forest-600" />
                  <span>Pinning GPS...</span>
                </>
              ) : (
                <>
                  <Compass className="w-3.5 h-3.5 text-forest-600" />
                  <span>Detect Current Location</span>
                </>
              )}
            </button>
          </div>

          {/* Location Status Banner (Success / Warning / Error) */}
          {locationStatus && (
            <div
              className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-2 animate-in fade-in ${
                locationStatus.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : locationStatus.type === 'warning'
                  ? 'bg-amber-50 border-amber-200 text-amber-900'
                  : locationStatus.type === 'error'
                  ? 'bg-rose-50 border-rose-200 text-rose-900'
                  : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}
            >
              <div className="flex items-center gap-2">
                {locationStatus.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : locationStatus.type === 'warning' ? (
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                ) : locationStatus.type === 'error' ? (
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                ) : (
                  <Loader2 className="w-4 h-4 text-blue-600 animate-spin shrink-0" />
                )}
                <span className="font-medium text-[11px]">{locationStatus.message}</span>
              </div>
              <button
                type="button"
                onClick={() => setLocationStatus(null)}
                className="text-slate-400 hover:text-slate-700 text-xs px-1.5 py-0.5 rounded cursor-pointer"
                title="Dismiss message"
              >
                ✕
              </button>
            </div>
          )}

          {/* 3 Selectors Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            {/* Crop Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Crop Species <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={crop}
                  onChange={(e) => setCrop(e.target.value)}
                  disabled={isLoadingMeta}
                  className={`w-full px-3 py-2.5 rounded-xl border bg-white text-xs font-semibold appearance-none focus:outline-hidden focus:ring-2 focus:ring-forest-500 transition-all cursor-pointer ${
                    validationErrors.crop ? 'border-rose-400' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {cropsList.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">
                  ▼
                </div>
              </div>
              {validationErrors.crop && (
                <p className="text-[10px] text-rose-500 mt-1 font-semibold">{validationErrors.crop}</p>
              )}
            </div>

            {/* State / Region Selector */}
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-bold text-slate-700">
                  State / Region <span className="text-rose-500">*</span>
                </label>
                {detectedLocationLabel && (
                  <span className="text-[9px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.2 rounded border border-emerald-200/70 flex items-center gap-1">
                    <Navigation className="w-2.5 h-2.5" />
                    GPS Auto-Filled
                  </span>
                )}
              </div>
              <div className="relative">
                <select
                  value={state}
                  onChange={(e) => handleStateChange(e.target.value)}
                  disabled={isLoadingMeta}
                  className={`w-full px-3 py-2.5 rounded-xl border bg-white text-xs font-semibold appearance-none focus:outline-hidden focus:ring-2 focus:ring-forest-500 transition-all cursor-pointer ${
                    validationErrors.state ? 'border-rose-400' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {statesList.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">
                  ▼
                </div>
              </div>
              {validationErrors.state && (
                <p className="text-[10px] text-rose-500 mt-1 font-semibold">{validationErrors.state}</p>
              )}
              <span className="text-[10px] text-slate-400 mt-0.5 block">
                {detectedLocationLabel ? `Detected: ${detectedLocationLabel}` : 'Select or click "Detect Current Location"'}
              </span>
            </div>

            {/* Cropping Season Selector */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Cropping Season <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <select
                  value={season}
                  onChange={(e) => setSeason(e.target.value)}
                  disabled={isLoadingMeta}
                  className={`w-full px-3 py-2.5 rounded-xl border bg-white text-xs font-semibold appearance-none focus:outline-hidden focus:ring-2 focus:ring-forest-500 transition-all cursor-pointer ${
                    validationErrors.season ? 'border-rose-400' : 'border-slate-200 hover:border-slate-300'
                  }`}
                >
                  {seasonsList.map((sea) => (
                    <option key={sea} value={sea}>
                      {sea}
                    </option>
                  ))}
                </select>
                <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-slate-400 text-xs">
                  ▼
                </div>
              </div>
              {validationErrors.season && (
                <p className="text-[10px] text-rose-500 mt-1 font-semibold">{validationErrors.season}</p>
              )}
            </div>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* SECTION 3: NUMERICAL AGRO-CLIMATIC & INPUT RATES */}
        {/* ------------------------------------------------------------- */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Crop Year */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                <span>Crop Year</span>
              </label>
              <span className="text-[10px] text-slate-400">1990–2035</span>
            </div>
            <input
              type="number"
              value={cropYear}
              onChange={(e) => setCropYear(e.target.value)}
              min={1990}
              max={2035}
              placeholder="e.g. 2024"
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-forest-500 ${
                validationErrors.cropYear ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
              }`}
            />
            {validationErrors.cropYear && (
              <p className="text-[10px] text-rose-500 font-semibold">{validationErrors.cropYear}</p>
            )}
          </div>

          {/* Annual Rainfall */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <CloudRain className="w-3.5 h-3.5 text-blue-500" />
                <span>Annual Rainfall</span>
              </label>
              <span className="text-[10px] font-semibold text-slate-500">mm</span>
            </div>
            <input
              type="number"
              step="any"
              value={annualRainfall}
              onChange={(e) => setAnnualRainfall(e.target.value)}
              min={1}
              max={10000}
              placeholder="e.g. 1750"
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-forest-500 ${
                validationErrors.annualRainfall ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
              }`}
            />
            {validationErrors.annualRainfall && (
              <p className="text-[10px] text-rose-500 font-semibold">{validationErrors.annualRainfall}</p>
            )}
            <p className="text-[10px] text-slate-400">National mean: ~1,435 mm</p>
          </div>

          {/* Fertilizer Rate */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <FlaskConical className="w-3.5 h-3.5 text-amber-500" />
                <span>Fertilizer Rate</span>
              </label>
              <span className="text-[10px] font-semibold text-slate-500">kg/ha</span>
            </div>
            <input
              type="number"
              step="any"
              value={fertilizerRate}
              onChange={(e) => setFertilizerRate(e.target.value)}
              min={0}
              max={1000}
              placeholder="e.g. 145"
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-forest-500 ${
                validationErrors.fertilizerRate ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
              }`}
            />
            {validationErrors.fertilizerRate && (
              <p className="text-[10px] text-rose-500 font-semibold">{validationErrors.fertilizerRate}</p>
            )}
            <p className="text-[10px] text-slate-400">National mean: ~137 kg/ha</p>
          </div>

          {/* Pesticide Rate */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Bug className="w-3.5 h-3.5 text-rose-500" />
                <span>Pesticide Rate</span>
              </label>
              <span className="text-[10px] font-semibold text-slate-500">kg/ha</span>
            </div>
            <input
              type="number"
              step="0.01"
              value={pesticideRate}
              onChange={(e) => setPesticideRate(e.target.value)}
              min={0}
              max={20}
              placeholder="e.g. 0.28"
              className={`w-full px-3 py-2 rounded-xl border text-xs font-medium focus:outline-hidden focus:ring-2 focus:ring-forest-500 ${
                validationErrors.pesticideRate ? 'border-rose-400 bg-rose-50/30' : 'border-slate-200'
              }`}
            />
            {validationErrors.pesticideRate && (
              <p className="text-[10px] text-rose-500 font-semibold">{validationErrors.pesticideRate}</p>
            )}
            <p className="text-[10px] text-slate-400">National mean: ~0.27 kg/ha</p>
          </div>
        </div>

        {/* ------------------------------------------------------------- */}
        {/* MANDATORY TRANSPARENCY NOTICE (STAGE 13 SPECIFICATION) */}
        {/* ------------------------------------------------------------- */}
        <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs flex items-start gap-2.5">
          <HelpCircle className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
          <p className="leading-relaxed text-[11px]">
            <span className="font-bold text-slate-800">Model Transparency Note: </span>
            Estimated yield based on historical agricultural data and model inputs. Actual yield may vary
            depending on weather, soil conditions, crop management and other factors.
          </p>
        </div>

        {/* Submit Button */}
        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={isLoading || isLoadingMeta}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-forest-600 hover:bg-forest-700 text-white font-bold text-xs shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all flex items-center justify-center gap-2 cursor-pointer"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Estimating Crop Yield...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>Calculate Predicted Yield</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
