import React, { useState, useEffect } from 'react';
import {
  Sprout,
  Thermometer,
  CloudRain,
  MapPin,
  Sparkles,
  Loader2,
  SlidersHorizontal,
  Compass,
  CheckCircle2,
  AlertCircle,
  FlaskConical
} from 'lucide-react';
import {
  CropRecommendationRequest,
  DistrictItem,
  SoilTypeItem,
  WeatherPreviewResponse
} from '../../types/crops';
import { cropApi } from '../../services/cropApi';

interface CropRecommendationFormProps {
  onSubmit: (data: CropRecommendationRequest) => Promise<void>;
  isLoading: boolean;
  error?: string | null;
}

interface ManualFormState {
  nitrogen: string;
  phosphorus: string;
  potassium: string;
  temperature: string;
  humidity: string;
  ph: string;
  rainfall: string;
}

interface ManualFormErrors {
  nitrogen?: string;
  phosphorus?: string;
  potassium?: string;
  temperature?: string;
  humidity?: string;
  ph?: string;
  rainfall?: string;
}

const EXPERT_PRESETS = [
  {
    name: 'Kharif Wetland Paddy',
    badge: 'High Rain / Alluvial',
    data: {
      nitrogen: '90',
      phosphorus: '42',
      potassium: '43',
      temperature: '20.8',
      humidity: '82.0',
      ph: '6.5',
      rainfall: '202.9'
    }
  },
  {
    name: 'Rabi Chickpea (Dry Pulse)',
    badge: 'Post-Monsoon',
    data: {
      nitrogen: '40',
      phosphorus: '68',
      potassium: '79',
      temperature: '18.5',
      humidity: '17.0',
      ph: '7.3',
      rainfall: '78.2'
    }
  },
  {
    name: 'Commercial Cotton',
    badge: 'Semi-Arid Vertisol',
    data: {
      nitrogen: '120',
      phosphorus: '40',
      potassium: '20',
      temperature: '24.0',
      humidity: '80.0',
      ph: '6.8',
      rainfall: '80.0'
    }
  }
];

export const CropRecommendationForm: React.FC<CropRecommendationFormProps> = ({
  onSubmit,
  isLoading,
  error
}) => {
  // Mode selection: 'farmer' (Zero manual math/chemistry) vs 'expert' (Lab sliders)
  const [activeTab, setActiveTab] = useState<'farmer' | 'expert'>('farmer');

  // -------------------------------------------------------------
  // Farmer Mode State
  // -------------------------------------------------------------
  const [districts, setDistricts] = useState<DistrictItem[]>([]);
  const [soilTypes, setSoilTypes] = useState<SoilTypeItem[]>([]);
  const [selectedDistrict, setSelectedDistrict] = useState<string>('pune');
  const [selectedSoilType, setSelectedSoilType] = useState<string>('black');
  const [detectedCoords, setDetectedCoords] = useState<{ lat: number; lon: number } | null>(null);
  const [isDetectingLocation, setIsDetectingLocation] = useState<boolean>(false);
  const [locationStatusMessage, setLocationStatusMessage] = useState<string | null>(null);

  // Weather Preview State
  const [weatherPreview, setWeatherPreview] = useState<WeatherPreviewResponse | null>(null);
  const [isLoadingWeather, setIsLoadingWeather] = useState<boolean>(false);

  // -------------------------------------------------------------
  // Expert Mode State
  // -------------------------------------------------------------
  const [manualData, setManualData] = useState<ManualFormState>({
    nitrogen: '',
    phosphorus: '',
    potassium: '',
    temperature: '',
    humidity: '',
    ph: '',
    rainfall: ''
  });
  const [manualErrors, setManualErrors] = useState<ManualFormErrors>({});

  // Fetch districts and soil types on initial mount
  useEffect(() => {
    let isMounted = true;
    const fetchMetadata = async () => {
      try {
        const resp = await cropApi.getLocationsAndSoils();
        if (isMounted) {
          setDistricts(resp.districts);
          setSoilTypes(resp.soil_types);
          if (resp.districts.length > 0 && !selectedDistrict) {
            setSelectedDistrict(resp.districts[0].id);
          }
        }
      } catch (err) {
        console.warn('Failed to load dynamic districts, using local fallback:', err);
      }
    };
    fetchMetadata();
    return () => {
      isMounted = false;
    };
  }, []);

  // Fetch weather preview whenever selectedDistrict or detectedCoords change
  useEffect(() => {
    let isMounted = true;
    const updateWeather = async () => {
      setIsLoadingWeather(true);
      try {
        const params = detectedCoords
          ? { latitude: detectedCoords.lat, longitude: detectedCoords.lon }
          : { district: selectedDistrict };
        const weather = await cropApi.getWeatherPreview(params);
        if (isMounted) {
          setWeatherPreview(weather);
        }
      } catch (err) {
        console.warn('Failed to preview weather:', err);
      } finally {
        if (isMounted) setIsLoadingWeather(false);
      }
    };

    if (activeTab === 'farmer') {
      updateWeather();
    }

    return () => {
      isMounted = false;
    };
  }, [selectedDistrict, detectedCoords, activeTab]);

  // Handle GPS Auto-Detection
  const handleDetectLocation = () => {
    if (!navigator.geolocation) {
      setLocationStatusMessage('GPS Geolocation is not supported in this browser.');
      return;
    }

    setIsDetectingLocation(true);
    setLocationStatusMessage('Accessing device GPS...');

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lon = pos.coords.longitude;
        setDetectedCoords({ lat, lon });
        setIsDetectingLocation(false);
        setLocationStatusMessage(`GPS Location pinned: ${lat.toFixed(2)}°N, ${lon.toFixed(2)}°E`);
      },
      (err) => {
        console.warn('Geolocation error:', err.message);
        setIsDetectingLocation(false);
        setLocationStatusMessage('GPS lookup declined or timed out. Defaulting to district selection.');
      },
      { timeout: 8000 }
    );
  };

  // Farmer Mode Submission
  const handleFarmerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload: CropRecommendationRequest = {
      soil_type: selectedSoilType,
      ...(detectedCoords
        ? { latitude: detectedCoords.lat, longitude: detectedCoords.lon }
        : { district: selectedDistrict })
    };
    await onSubmit(payload);
  };

  // Expert Mode Validation & Submission
  const validateManual = (): boolean => {
    const errs: ManualFormErrors = {};
    const n = parseFloat(manualData.nitrogen);
    if (isNaN(n) || manualData.nitrogen.trim() === '') errs.nitrogen = 'Nitrogen (N) is required';
    else if (n < 0 || n > 300) errs.nitrogen = 'Range: 0 - 300 kg/ha';

    const p = parseFloat(manualData.phosphorus);
    if (isNaN(p) || manualData.phosphorus.trim() === '') errs.phosphorus = 'Phosphorus (P) is required';
    else if (p < 0 || p > 300) errs.phosphorus = 'Range: 0 - 300 kg/ha';

    const k = parseFloat(manualData.potassium);
    if (isNaN(k) || manualData.potassium.trim() === '') errs.potassium = 'Potassium (K) is required';
    else if (k < 0 || k > 300) errs.potassium = 'Range: 0 - 300 kg/ha';

    const t = parseFloat(manualData.temperature);
    if (isNaN(t) || manualData.temperature.trim() === '') errs.temperature = 'Temperature is required';
    else if (t < -10 || t > 60) errs.temperature = 'Range: -10 to 60 °C';

    const h = parseFloat(manualData.humidity);
    if (isNaN(h) || manualData.humidity.trim() === '') errs.humidity = 'Humidity is required';
    else if (h < 0 || h > 100) errs.humidity = 'Range: 0 - 100%';

    const phVal = parseFloat(manualData.ph);
    if (isNaN(phVal) || manualData.ph.trim() === '') errs.ph = 'Soil pH is required';
    else if (phVal < 0 || phVal > 14) errs.ph = 'Range: 0.0 - 14.0';

    const r = parseFloat(manualData.rainfall);
    if (isNaN(r) || manualData.rainfall.trim() === '') errs.rainfall = 'Rainfall is required';
    else if (r < 0 || r > 2000) errs.rainfall = 'Range: 0 - 2000 mm';

    setManualErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateManual()) return;

    const payload: CropRecommendationRequest = {
      nitrogen: parseFloat(manualData.nitrogen),
      phosphorus: parseFloat(manualData.phosphorus),
      potassium: parseFloat(manualData.potassium),
      temperature: parseFloat(manualData.temperature),
      humidity: parseFloat(manualData.humidity),
      ph: parseFloat(manualData.ph),
      rainfall: parseFloat(manualData.rainfall)
    };
    await onSubmit(payload);
  };

  const handlePresetSelect = (presetData: ManualFormState) => {
    setManualData(presetData);
    setManualErrors({});
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6 space-y-6">
      {/* Mode Switcher Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <h2 className="text-base font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Sprout className="w-5 h-5 text-forest-700" />
            Smart Crop Recommendation
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Select your field location and soil type — weather & soil nutrients are auto-resolved.
          </p>
        </div>

        <div className="flex items-center bg-slate-100 p-1 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setActiveTab('farmer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'farmer'
                ? 'bg-white text-forest-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Compass className="w-3.5 h-3.5 text-forest-600" />
            Farmer Mode
            <span className="text-[9px] bg-forest-100 text-forest-800 px-1.5 py-0.2 rounded-full font-semibold">
              Auto
            </span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('expert')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
              activeTab === 'expert'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
            Expert / Lab Mode
          </button>
        </div>
      </div>

      {/* Global Error Banner */}
      {error && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 1: FARMER MODE (ZERO TECHNICAL/MATH FRICTION) */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'farmer' && (
        <form onSubmit={handleFarmerSubmit} className="space-y-6">
          {/* Step 1: Location & Micro-Climate */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-forest-700" />
                1. Farm Location & Climate
              </label>
              <button
                type="button"
                onClick={handleDetectLocation}
                disabled={isDetectingLocation}
                className="text-[11px] font-bold text-forest-700 hover:text-forest-900 bg-forest-50 hover:bg-forest-100 px-2.5 py-1 rounded-lg border border-forest-200 transition-colors flex items-center gap-1"
              >
                {isDetectingLocation ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Compass className="w-3.5 h-3.5" />
                )}
                Use GPS Location
              </button>
            </div>

            {locationStatusMessage && (
              <p className="text-[11px] text-forest-700 bg-forest-50/80 px-3 py-1.5 rounded-lg border border-forest-100 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-forest-600 shrink-0" />
                {locationStatusMessage}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-[11px] font-semibold text-slate-600 mb-1 block">
                  Select Agricultural District
                </label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => {
                    setSelectedDistrict(e.target.value);
                    setDetectedCoords(null);
                    setLocationStatusMessage(null);
                  }}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20 font-medium text-slate-800"
                >
                  {districts.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name} ({d.state})
                    </option>
                  ))}
                  {districts.length === 0 && (
                    <>
                      <option value="pune">Pune (Maharashtra)</option>
                      <option value="nashik">Nashik (Maharashtra)</option>
                      <option value="ahmednagar">Ahmednagar (Maharashtra)</option>
                      <option value="satara">Satara (Maharashtra)</option>
                      <option value="sangli">Sangli (Maharashtra)</option>
                      <option value="solapur">Solapur (Maharashtra)</option>
                      <option value="kolhapur">Kolhapur (Maharashtra)</option>
                      <option value="ludhiana">Ludhiana (Punjab)</option>
                      <option value="karnal">Karnal (Haryana)</option>
                      <option value="varanasi">Varanasi (Uttar Pradesh)</option>
                      <option value="guntur">Guntur (Andhra Pradesh)</option>
                      <option value="belagavi">Belagavi (Karnataka)</option>
                    </>
                  )}
                </select>
              </div>

              {/* Live Weather Preview Badge */}
              <div className="bg-slate-50 rounded-xl border border-slate-200/80 p-3 flex flex-col justify-between">
                <div className="flex items-center justify-between mb-1">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                    <CloudRain className="w-3.5 h-3.5 text-sky-600" />
                    Auto-Fetched Weather
                  </span>
                  {isLoadingWeather ? (
                    <span className="text-[10px] text-slate-400 flex items-center gap-1">
                      <Loader2 className="w-3 h-3 animate-spin" /> Querying API...
                    </span>
                  ) : (
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.2 rounded-full border border-emerald-100">
                      {weatherPreview?.is_live_api ? 'Open-Meteo Live' : 'Regional Normal'}
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-white rounded-lg p-1.5 border border-slate-100">
                    <span className="text-[10px] text-slate-400 block">Temp</span>
                    <strong className="text-xs text-slate-800 font-extrabold">
                      {weatherPreview ? `${weatherPreview.temperature}°C` : '--'}
                    </strong>
                  </div>
                  <div className="bg-white rounded-lg p-1.5 border border-slate-100">
                    <span className="text-[10px] text-slate-400 block">Humidity</span>
                    <strong className="text-xs text-slate-800 font-extrabold">
                      {weatherPreview ? `${weatherPreview.humidity}%` : '--'}
                    </strong>
                  </div>
                  <div className="bg-white rounded-lg p-1.5 border border-slate-100">
                    <span className="text-[10px] text-slate-400 block">Rainfall</span>
                    <strong className="text-xs text-slate-800 font-extrabold">
                      {weatherPreview ? `${weatherPreview.rainfall} mm` : '--'}
                    </strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Step 2: Visual Soil Selection */}
          <div className="space-y-3 pt-2">
            <label className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Sprout className="w-4 h-4 text-forest-700" />
              2. Field Soil Texture
            </label>
            <p className="text-xs text-slate-500 -mt-1">
              Select the soil texture matching your field. Soil Health Card nutrient medians (N-P-K, pH) are applied automatically.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              {(soilTypes.length > 0 ? soilTypes : [
                { id: 'black', name: 'Black Cotton Soil (Regur)', description: 'Deep basalt clay, rich in Potassium & moisture retention', texture: 'High K, Alkaline pH' },
                { id: 'red', name: 'Red & Laterite Soil', description: 'Porous iron-rich loam, well-drained and slightly acidic', texture: 'Acidic pH, Low P' },
                { id: 'alluvial', name: 'Alluvial River Loam', description: 'Fertile river silt loam, balanced high macronutrients', texture: 'Neutral pH, Balanced NPK' },
                { id: 'sandy', name: 'Sandy & Arid Soil', description: 'Light coarse sand with high drainage for dry-land pulses', texture: 'Low N, Fast Draining' },
                { id: 'clay_loam', name: 'Clay Loam Soil', description: 'Balanced heavy garden loam with high water capacity', texture: 'High Organic Base' }
              ]).map((soil) => (
                <button
                  key={soil.id}
                  type="button"
                  onClick={() => setSelectedSoilType(soil.id)}
                  className={`p-3 rounded-xl border text-left transition-all ${
                    selectedSoilType === soil.id
                      ? 'border-forest-600 bg-forest-50/70 ring-2 ring-forest-500/20'
                      : 'border-slate-200 bg-white hover:bg-slate-50/80'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="text-xs font-bold text-slate-900">{soil.name}</span>
                    {selectedSoilType === soil.id && (
                      <CheckCircle2 className="w-4 h-4 text-forest-700 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 leading-snug mb-1.5">{soil.description}</p>
                  <span className="text-[9px] font-bold text-forest-800 bg-white px-2 py-0.5 rounded-full border border-forest-100 inline-block">
                    {soil.texture}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* Submit Action */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-5 rounded-xl bg-forest-800 hover:bg-forest-900 text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Resolving Agro-Climatic Intelligence & Predicting...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 text-lime-300" />
                  Recommend Best Crops for This Field
                </>
              )}
            </button>
            <p className="text-center text-[10px] text-slate-400 mt-2">
              Auto-resolves 7 soil & climate features via Open-Meteo live API and ICAR district soil baselines.
            </p>
          </div>
        </form>
      )}

      {/* ------------------------------------------------------------- */}
      {/* TAB 2: EXPERT / LAB MODE (MANUAL OVERRIDES) */}
      {/* ------------------------------------------------------------- */}
      {activeTab === 'expert' && (
        <form onSubmit={handleManualSubmit} className="space-y-6">
          {/* Quick Presets */}
          <div>
            <label className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block mb-2">
              Pre-Configured Laboratory Benchmarks
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {EXPERT_PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => handlePresetSelect(p.data)}
                  className="p-2.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-forest-50 hover:border-forest-200 text-left transition-all"
                >
                  <div className="text-xs font-bold text-slate-800">{p.name}</div>
                  <span className="text-[10px] text-forest-700 font-semibold">{p.badge}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 7 Manual Numeric Fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* Soil Nutrients */}
            <div className="space-y-3">
              <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <FlaskConical className="w-4 h-4 text-forest-700" />
                Soil Chemical Nutrients (kg/ha)
              </span>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Nitrogen (N)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 90"
                  value={manualData.nitrogen}
                  onChange={(e) => setManualData({ ...manualData, nitrogen: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.nitrogen && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.nitrogen}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Phosphorus (P)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 42"
                  value={manualData.phosphorus}
                  onChange={(e) => setManualData({ ...manualData, phosphorus: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.phosphorus && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.phosphorus}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Potassium (K)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 43"
                  value={manualData.potassium}
                  onChange={(e) => setManualData({ ...manualData, potassium: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.potassium && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.potassium}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Soil pH (0.0 - 14.0)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 6.5"
                  value={manualData.ph}
                  onChange={(e) => setManualData({ ...manualData, ph: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.ph && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.ph}</p>
                )}
              </div>
            </div>

            {/* Environmental Parameters */}
            <div className="space-y-3">
              <span className="text-xs font-extrabold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Thermometer className="w-4 h-4 text-amber-600" />
                Climate & Weather Parameters
              </span>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Temperature (°C)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 20.8"
                  value={manualData.temperature}
                  onChange={(e) => setManualData({ ...manualData, temperature: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.temperature && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.temperature}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Relative Humidity (%)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 82.0"
                  value={manualData.humidity}
                  onChange={(e) => setManualData({ ...manualData, humidity: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.humidity && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.humidity}</p>
                )}
              </div>

              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  Rainfall (mm)
                </label>
                <input
                  type="number"
                  step="any"
                  placeholder="e.g. 202.9"
                  value={manualData.rainfall}
                  onChange={(e) => setManualData({ ...manualData, rainfall: e.target.value })}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-500/20"
                />
                {manualErrors.rainfall && (
                  <p className="text-[10px] text-rose-600 mt-1">{manualErrors.rainfall}</p>
                )}
              </div>
            </div>
          </div>

          {/* Expert Submit */}
          <div className="pt-2">
            <button
              type="submit"
              disabled={isLoading}
              className="w-full py-3 px-5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-sm shadow-md transition-all flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Executing Random Forest Inference...
                </>
              ) : (
                <>
                  <SlidersHorizontal className="w-4 h-4 text-emerald-400" />
                  Evaluate Custom Lab Parameters
                </>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
