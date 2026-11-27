import React, { useState, useEffect } from 'react';
import {
  FlaskConical,
  Sprout,
  HelpCircle,
  Loader2,
  AlertCircle,
  SlidersHorizontal,
  CheckCircle2,
  Sparkles,
  Layers,
  Info,
  Scale
} from 'lucide-react';
import {
  FertilizerRecommendationRequest,
  FertilizerStrategy,
  PhosphorusMethod,
  SupportedCropItem,
  SupportedFertilizerCropsResponse
} from '../../types/fertilizer';
import { fertilizerApi } from '../../services/fertilizerApi';

interface FertilizerRecommendationFormProps {
  onSubmit: (data: FertilizerRecommendationRequest) => Promise<void>;
  isLoading: boolean;
  error?: string | null;
}

interface PresetScenario {
  name: string;
  badge: string;
  description: string;
  data: {
    crop: string;
    state: string;
    zone: string;
    soil_type: string;
    target_yield_t_ha: string;
    soil_nitrogen_kgha: string;
    soil_phosphorus_kgha: string;
    soil_potassium_kgha: string;
    phosphorus_method: PhosphorusMethod;
    fym_applied_t_ha: string;
    strategy: FertilizerStrategy;
    complex_product_id: string;
  };
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    name: 'Hybrid Maize — High-Yield Intensive (Zone 6)',
    badge: 'UAS Bengaluru POP',
    description: 'Target 6.0 t/ha grain yield on Red Sandy Loam using DAP + Urea + MOP.',
    data: {
      crop: 'Hybrid Maize',
      state: 'Karnataka',
      zone: 'Zone 6 (Southern Dry Zone)',
      soil_type: 'Red Sandy Loam',
      target_yield_t_ha: '6.0',
      soil_nitrogen_kgha: '220',
      soil_phosphorus_kgha: '25',
      soil_potassium_kgha: '180',
      phosphorus_method: 'bray_p1',
      fym_applied_t_ha: '0',
      strategy: 'DAP_UREA_MOP',
      complex_product_id: '',
    },
  },
  {
    name: 'Finger Millet (Ragi) — INM with Farmyard Manure',
    badge: 'Organic Integration',
    description: 'Target 3.5 t/ha yield with 5 t/ha FYM integration in Southern Dry Zone.',
    data: {
      crop: 'Finger Millet',
      state: 'Karnataka',
      zone: 'Zone 6 (Southern Dry Zone)',
      soil_type: 'Red Sandy Loam',
      target_yield_t_ha: '3.5',
      soil_nitrogen_kgha: '210',
      soil_phosphorus_kgha: '20',
      soil_potassium_kgha: '140',
      phosphorus_method: 'olsen_p',
      fym_applied_t_ha: '5.0',
      strategy: 'DAP_UREA_MOP',
      complex_product_id: '',
    },
  },
  {
    name: 'Aerobic Rice — Straight Fertilizers (SSP with Sulfur)',
    badge: 'Straight Nutrient',
    description: 'Target 4.5 t/ha using SSP + Urea + MOP to capitalize on 11% sulfur.',
    data: {
      crop: 'Aerobic Rice',
      state: 'Karnataka',
      zone: 'Zone 5 (Eastern Dry Zone)',
      soil_type: 'Clay Loam',
      target_yield_t_ha: '4.5',
      soil_nitrogen_kgha: '200',
      soil_phosphorus_kgha: '22',
      soil_potassium_kgha: '160',
      phosphorus_method: 'olsen_p',
      fym_applied_t_ha: '0',
      strategy: 'SSP_UREA_MOP',
      complex_product_id: '',
    },
  },
  {
    name: 'Finger Millet — NPK Complex (12:32:16 Grade)',
    badge: 'Complex Grade',
    description: 'Target 4.0 t/ha using NPK 12:32:16 complex basal allocation.',
    data: {
      crop: 'Finger Millet',
      state: 'Karnataka',
      zone: 'Zone 6 (Southern Dry Zone)',
      soil_type: 'Red Sandy Loam',
      target_yield_t_ha: '4.0',
      soil_nitrogen_kgha: '230',
      soil_phosphorus_kgha: '28',
      soil_potassium_kgha: '150',
      phosphorus_method: 'olsen_p',
      fym_applied_t_ha: '2.5',
      strategy: 'NPK_COMPLEX',
      complex_product_id: 'NPK_12_32_16',
    },
  },
];

export const FertilizerRecommendationForm: React.FC<FertilizerRecommendationFormProps> = ({
  onSubmit,
  isLoading,
  error,
}) => {
  // Supported crop metadata from API
  const [supportedData, setSupportedData] = useState<SupportedFertilizerCropsResponse | null>(null);
  const [metadataLoading, setMetadataLoading] = useState<boolean>(true);
  const [metadataError, setMetadataError] = useState<string | null>(null);

  // Form State
  const [crop, setCrop] = useState<string>('Hybrid Maize');
  const [stateName, setStateName] = useState<string>('Karnataka');
  const [zone, setZone] = useState<string>('Zone 6 (Southern Dry Zone)');
  const [soilType, setSoilType] = useState<string>('Red Sandy Loam');
  const [targetYield, setTargetYield] = useState<string>('6.0');

  // Soil Test Values
  const [soilN, setSoilN] = useState<string>('220');
  const [soilP, setSoilP] = useState<string>('25');
  const [soilK, setSoilK] = useState<string>('180');

  // Analytical Methods
  const [phosphorusMethod, setPhosphorusMethod] = useState<PhosphorusMethod>('bray_p1');
  const [fymApplied, setFymApplied] = useState<string>('0');

  // Fertilizer Strategy
  const [strategy, setStrategy] = useState<FertilizerStrategy>('DAP_UREA_MOP');
  const [complexProductId, setComplexProductId] = useState<string>('NPK_10_26_26');

  // Validation errors
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});

  // Active crop metadata lookup
  const activeCropMetadata: SupportedCropItem | undefined = supportedData?.supported_crops.find(
    (c) => c.crop_name.toLowerCase() === crop.toLowerCase()
  );

  // Fetch supported metadata on mount
  useEffect(() => {
    let isMounted = true;
    const fetchMetadata = async () => {
      try {
        setMetadataLoading(true);
        const data = await fertilizerApi.getSupportedCrops();
        if (isMounted) {
          setSupportedData(data);
          setMetadataError(null);
        }
      } catch (err: any) {
        if (isMounted) {
          console.error('Failed to load supported fertilizer crops:', err);
          setMetadataError('Failed to fetch supported crop calibrations from server.');
        }
      } finally {
        if (isMounted) setMetadataLoading(false);
      }
    };
    fetchMetadata();
    return () => {
      isMounted = false;
    };
  }, []);

  // When crop changes, auto-bind zone, soil type, and mandatory phosphorus extractant
  const handleCropChange = (newCrop: string) => {
    setCrop(newCrop);

    if (newCrop === 'Hybrid Maize') {
      setZone('Zone 6 (Southern Dry Zone)');
      setSoilType('Red Sandy Loam');
      setTargetYield('6.0');
      setPhosphorusMethod('bray_p1');
      setFymApplied('0'); // Maize equations do not calibrate FYM substitution
    } else if (newCrop === 'Finger Millet') {
      setZone('Zone 6 (Southern Dry Zone)');
      setSoilType('Red Sandy Loam');
      setTargetYield('3.5');
      setPhosphorusMethod('olsen_p');
      setFymApplied('5.0');
    } else if (newCrop === 'Aerobic Rice') {
      setZone('Zone 5 (Eastern Dry Zone)');
      setSoilType('Clay Loam');
      setTargetYield('4.5');
      setPhosphorusMethod('olsen_p');
      setFymApplied('0');
    }
  };

  const handleApplyPreset = (preset: PresetScenario) => {
    setCrop(preset.data.crop);
    setStateName(preset.data.state);
    setZone(preset.data.zone);
    setSoilType(preset.data.soil_type);
    setTargetYield(preset.data.target_yield_t_ha);
    setSoilN(preset.data.soil_nitrogen_kgha);
    setSoilP(preset.data.soil_phosphorus_kgha);
    setSoilK(preset.data.soil_potassium_kgha);
    setPhosphorusMethod(preset.data.phosphorus_method);
    setFymApplied(preset.data.fym_applied_t_ha);
    setStrategy(preset.data.strategy);
    if (preset.data.complex_product_id) {
      setComplexProductId(preset.data.complex_product_id);
    }
    setValidationErrors({});
  };

  const validate = (): boolean => {
    const errors: Record<string, string> = {};

    const yieldNum = parseFloat(targetYield);
    if (isNaN(yieldNum) || yieldNum <= 0) {
      errors.targetYield = 'Please enter a valid positive target yield (t/ha).';
    } else if (activeCropMetadata) {
      const [minY, maxY] = activeCropMetadata.yield_range_t_ha;
      if (yieldNum < minY || yieldNum > maxY) {
        errors.targetYield = `Target yield must be within calibrated range (${minY} – ${maxY} t/ha).`;
      }
    }

    const nNum = parseFloat(soilN);
    if (isNaN(nNum) || nNum < 0 || nNum > 1000) {
      errors.soilN = 'Soil available N must be between 0 and 1,000 kg/ha.';
    }

    const pNum = parseFloat(soilP);
    if (isNaN(pNum) || pNum < 0 || pNum > 300) {
      errors.soilP = 'Soil available P must be between 0 and 300 kg/ha.';
    }

    const kNum = parseFloat(soilK);
    if (isNaN(kNum) || kNum < 0 || kNum > 1200) {
      errors.soilK = 'Soil available K must be between 0 and 1,200 kg/ha.';
    }

    if (activeCropMetadata) {
      if (activeCropMetadata.required_phosphorus_method !== phosphorusMethod) {
        errors.phosphorusMethod = `${crop} requires '${activeCropMetadata.required_phosphorus_method}' extractant method.`;
      }

      if (!activeCropMetadata.supports_fym && parseFloat(fymApplied) > 0) {
        errors.fymApplied = `${crop} STCR equation does not calibrate FYM substitution. Please enter 0.`;
      }
    }

    const fymNum = parseFloat(fymApplied);
    if (isNaN(fymNum) || fymNum < 0 || fymNum > 50) {
      errors.fymApplied = 'FYM application rate must be between 0 and 50 t/ha.';
    }

    setValidationErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    const requestPayload: FertilizerRecommendationRequest = {
      crop,
      state: stateName,
      zone,
      soil_type: soilType,
      target_yield_t_ha: parseFloat(targetYield),
      soil_nitrogen_kgha: parseFloat(soilN),
      soil_phosphorus_kgha: parseFloat(soilP),
      soil_potassium_kgha: parseFloat(soilK),
      nitrogen_method: 'kmno4_n',
      phosphorus_method: phosphorusMethod,
      potassium_method: 'nh4oac_k',
      fym_applied_t_ha: parseFloat(fymApplied) || 0.0,
      strategy,
      complex_product_id: strategy === 'NPK_COMPLEX' ? complexProductId : null,
    };

    await onSubmit(requestPayload);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-2xs overflow-hidden">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 p-6 text-white">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <FlaskConical className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-bold tracking-tight">
                STCR Targeted Yield Fertilizer Engine
              </h2>
            </div>
            <p className="text-xs text-slate-300 max-w-2xl">
              Calculates precise N, P₂O₅, and K₂O requirements using Soil Test Crop Response equations calibrated by
              University of Agricultural Sciences (UAS), Bengaluru. Converts elemental demands to FCO 1985 statutory
              commercial fertilizers with UAS Package of Practices physiological split scheduling.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-200 border border-emerald-400/30">
              <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
              Grade A Calibrations
            </span>
          </div>
        </div>
      </div>

      {/* Preset Scenarios Strip */}
      <div className="p-4 sm:p-6 bg-slate-50/80 border-b border-slate-200">
        <div className="flex items-center gap-2 mb-3">
          <SlidersHorizontal className="w-4 h-4 text-emerald-700" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
            Calibrated Field Trial Presets
          </h3>
          <span className="text-[10px] text-slate-500 font-medium">
            (Instant setup of verified agronomic benchmarks)
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {PRESET_SCENARIOS.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleApplyPreset(preset)}
              className="text-left p-3 rounded-xl bg-white border border-slate-200 hover:border-emerald-500 hover:shadow-xs transition-all cursor-pointer group flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between gap-1 mb-1">
                  <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    {preset.badge}
                  </span>
                </div>
                <div className="font-bold text-xs text-slate-800 group-hover:text-emerald-700 transition-colors">
                  {preset.name}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 line-clamp-2 leading-relaxed">
                  {preset.description}
                </p>
              </div>
              <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between text-[10px] text-emerald-700 font-semibold">
                <span>Load Scenario</span>
                <span className="group-hover:translate-x-0.5 transition-transform">→</span>
              </div>
            </button>
          ))}
        </div>
      </div>

      {/* Main Input Form */}
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {/* Error message banner */}
        {(error || metadataError) && (
          <div className="p-4 rounded-xl bg-red-50 border border-red-200 flex items-start gap-3 text-red-800">
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div className="text-xs space-y-1">
              <div className="font-bold">Recommendation Request Error</div>
              <div>{error || metadataError}</div>
            </div>
          </div>
        )}

        {/* SECTION 1: CROP & TARGET YIELD */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Sprout className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              1. Crop & Production Target
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Crop Selector */}
            <div className="space-y-1">
              <label htmlFor="fert-crop" className="block text-xs font-bold text-slate-700">
                Target Crop <span className="text-red-500">*</span>
              </label>
              <select
                id="fert-crop"
                value={crop}
                onChange={(e) => handleCropChange(e.target.value)}
                disabled={metadataLoading || isLoading}
                className="w-full text-xs font-semibold rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all cursor-pointer"
              >
                {supportedData?.supported_crops ? (
                  supportedData.supported_crops.map((c) => (
                    <option key={c.crop_name} value={c.crop_name}>
                      {c.crop_name} ({c.botanical_name})
                    </option>
                  ))
                ) : (
                  <>
                    <option value="Hybrid Maize">Hybrid Maize (Zea mays L.)</option>
                    <option value="Finger Millet">Finger Millet / Ragi (Eleusine coracana)</option>
                    <option value="Aerobic Rice">Aerobic Rice (Oryza sativa L.)</option>
                  </>
                )}
              </select>
              <p className="text-[10px] text-slate-500">
                Peer-reviewed STCR calibration database
              </p>
            </div>

            {/* State & Zone */}
            <div className="space-y-1">
              <label htmlFor="fert-zone" className="block text-xs font-bold text-slate-700">
                Agro-Climatic Zone
              </label>
              <input
                id="fert-zone"
                type="text"
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                disabled={isLoading}
                className="w-full text-xs rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
              />
              <p className="text-[10px] text-slate-500">
                State: Karnataka (UAS Bengaluru jurisdiction)
              </p>
            </div>

            {/* Soil Type */}
            <div className="space-y-1">
              <label htmlFor="fert-soil" className="block text-xs font-bold text-slate-700">
                Soil Type / Order
              </label>
              <input
                id="fert-soil"
                type="text"
                value={soilType}
                onChange={(e) => setSoilType(e.target.value)}
                disabled={isLoading}
                className="w-full text-xs rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-slate-700 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all"
              />
              <p className="text-[10px] text-slate-500">
                {activeCropMetadata ? `Calibrated on: ${activeCropMetadata.soil_order}` : 'Alfisols / Inceptisols'}
              </p>
            </div>

            {/* Target Yield */}
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <label htmlFor="fert-yield" className="block text-xs font-bold text-slate-700">
                  Target Yield (t/ha) <span className="text-red-500">*</span>
                </label>
                {activeCropMetadata && (
                  <span className="text-[10px] text-emerald-700 font-semibold">
                    [{activeCropMetadata.yield_range_t_ha[0]} – {activeCropMetadata.yield_range_t_ha[1]} t/ha]
                  </span>
                )}
              </div>
              <input
                id="fert-yield"
                type="number"
                step="0.1"
                min="1.0"
                max="20.0"
                value={targetYield}
                onChange={(e) => setTargetYield(e.target.value)}
                disabled={isLoading}
                className={`w-full text-xs font-bold rounded-xl border px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all ${
                  validationErrors.targetYield
                    ? 'border-red-500 bg-red-50/30'
                    : 'border-slate-300 bg-white'
                }`}
              />
              {validationErrors.targetYield ? (
                <p className="text-[10px] text-red-600 font-medium">{validationErrors.targetYield}</p>
              ) : (
                <p className="text-[10px] text-slate-500">
                  Equivalent to {parseFloat(targetYield || '0') * 10} quintals/ha (q/ha)
                </p>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 2: SOIL TEST VALUES & EXTRACTANTS */}
        <div className="space-y-4">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <Scale className="w-4 h-4 text-emerald-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                2. Soil Health Laboratory Test Values (kg/ha)
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-slate-500 flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              Method-Matched Analytical Extraction
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {/* Soil Available Nitrogen */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="fert-soil-n" className="text-xs font-bold text-slate-800">
                  Available Nitrogen (N)
                </label>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  KMnO₄-N
                </span>
              </div>
              <div className="relative">
                <input
                  id="fert-soil-n"
                  type="number"
                  step="1"
                  min="0"
                  max="1000"
                  value={soilN}
                  onChange={(e) => setSoilN(e.target.value)}
                  disabled={isLoading}
                  className={`w-full text-xs font-bold rounded-xl border px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all ${
                    validationErrors.soilN
                      ? 'border-red-500 bg-red-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                />
                <span className="absolute right-3 top-2.5 text-[10px] text-slate-400 font-bold">
                  kg/ha
                </span>
              </div>
              {validationErrors.soilN ? (
                <p className="text-[10px] text-red-600">{validationErrors.soilN}</p>
              ) : (
                <p className="text-[10px] text-slate-500">
                  {activeCropMetadata
                    ? `Envelope: ${activeCropMetadata.n_calibration_range_kgha[0]} – ${activeCropMetadata.n_calibration_range_kgha[1]} kg/ha`
                    : 'Typical: 140 – 480 kg/ha'}
                </p>
              )}
            </div>

            {/* Soil Available Phosphorus */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="fert-soil-p" className="text-xs font-bold text-slate-800">
                  Available Phosphorus (P₂O₅)
                </label>
                <span
                  className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                    phosphorusMethod === 'bray_p1'
                      ? 'bg-amber-50 text-amber-800 border-amber-200'
                      : 'bg-blue-50 text-blue-800 border-blue-200'
                  }`}
                >
                  {phosphorusMethod === 'bray_p1' ? 'Bray-1 (P₁)' : 'Olsen (0.5M NaHCO₃)'}
                </span>
              </div>
              <div className="relative">
                <input
                  id="fert-soil-p"
                  type="number"
                  step="0.5"
                  min="0"
                  max="300"
                  value={soilP}
                  onChange={(e) => setSoilP(e.target.value)}
                  disabled={isLoading}
                  className={`w-full text-xs font-bold rounded-xl border px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all ${
                    validationErrors.soilP
                      ? 'border-red-500 bg-red-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                />
                <span className="absolute right-3 top-2.5 text-[10px] text-slate-400 font-bold">
                  kg/ha
                </span>
              </div>
              {validationErrors.soilP ? (
                <p className="text-[10px] text-red-600">{validationErrors.soilP}</p>
              ) : (
                <p className="text-[10px] text-slate-500">
                  {activeCropMetadata
                    ? `Envelope: ${activeCropMetadata.p_calibration_range_kgha[0]} – ${activeCropMetadata.p_calibration_range_kgha[1]} kg/ha`
                    : 'Mandated by crop calibration'}
                </p>
              )}
            </div>

            {/* Soil Available Potassium */}
            <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-2">
              <div className="flex items-center justify-between">
                <label htmlFor="fert-soil-k" className="text-xs font-bold text-slate-800">
                  Available Potassium (K₂O)
                </label>
                <span className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                  1N NH₄OAc-K
                </span>
              </div>
              <div className="relative">
                <input
                  id="fert-soil-k"
                  type="number"
                  step="1"
                  min="0"
                  max="1200"
                  value={soilK}
                  onChange={(e) => setSoilK(e.target.value)}
                  disabled={isLoading}
                  className={`w-full text-xs font-bold rounded-xl border px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all ${
                    validationErrors.soilK
                      ? 'border-red-500 bg-red-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                />
                <span className="absolute right-3 top-2.5 text-[10px] text-slate-400 font-bold">
                  kg/ha
                </span>
              </div>
              {validationErrors.soilK ? (
                <p className="text-[10px] text-red-600">{validationErrors.soilK}</p>
              ) : (
                <p className="text-[10px] text-slate-500">
                  {activeCropMetadata
                    ? `Envelope: ${activeCropMetadata.k_calibration_range_kgha[0]} – ${activeCropMetadata.k_calibration_range_kgha[1]} kg/ha`
                    : 'Flame photometric extraction'}
                </p>
              )}
            </div>
          </div>

          {/* Extractant method validation note & FYM row */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            {/* Phosphorus Extractant Selector / Indicator */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <span className="text-xs font-bold text-slate-700">
                  Mandatory Phosphorus Method
                </span>
                <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  Auto-Bound
                </span>
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed mb-2">
                {crop === 'Hybrid Maize'
                  ? 'Hybrid Maize STCR calibration was developed exclusively using Bray & Kurtz No. 1 (acid/neutral Alfisols).'
                  : `${crop} STCR calibration was developed exclusively using 0.5M NaHCO₃ Olsen extraction.`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPhosphorusMethod('bray_p1')}
                  disabled={crop !== 'Hybrid Maize'}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                    phosphorusMethod === 'bray_p1'
                      ? 'bg-amber-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  Bray-1 (bray_p1)
                </button>
                <button
                  type="button"
                  onClick={() => setPhosphorusMethod('olsen_p')}
                  disabled={crop === 'Hybrid Maize'}
                  className={`flex-1 py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${
                    phosphorusMethod === 'olsen_p'
                      ? 'bg-blue-600 text-white shadow-xs'
                      : 'bg-white text-slate-600 border border-slate-200 opacity-60 cursor-not-allowed'
                  }`}
                >
                  Olsen (olsen_p)
                </button>
              </div>
            </div>

            {/* Farmyard Manure (FYM) Input */}
            <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex flex-col justify-between">
              <div className="flex items-center justify-between mb-1">
                <label htmlFor="fert-fym" className="text-xs font-bold text-slate-700">
                  Farmyard Manure (FYM Applied)
                </label>
                {activeCropMetadata?.supports_fym ? (
                  <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Organic Substitution Supported
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold text-slate-600 bg-slate-200 px-2 py-0.5 rounded">
                    Not Calibrated in Equation
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-600 leading-relaxed mb-2">
                {activeCropMetadata?.supports_fym
                  ? 'Incorporates mineralized nutrient release credits (N, P₂O₅, K₂O) per tonne of well-rotted FYM.'
                  : 'Hybrid Maize STCR regression equation does not include an FYM substitution coefficient.'}
              </p>
              <div className="relative">
                <input
                  id="fert-fym"
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={fymApplied}
                  onChange={(e) => setFymApplied(e.target.value)}
                  disabled={!activeCropMetadata?.supports_fym || isLoading}
                  className={`w-full text-xs font-bold rounded-xl border px-3 py-2 text-slate-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all ${
                    !activeCropMetadata?.supports_fym
                      ? 'bg-slate-100 text-slate-400 cursor-not-allowed border-slate-200'
                      : validationErrors.fymApplied
                      ? 'border-red-500 bg-red-50/30'
                      : 'border-slate-300 bg-white'
                  }`}
                />
                <span className="absolute right-3 top-2.5 text-[10px] text-slate-400 font-bold">
                  t/ha
                </span>
              </div>
              {validationErrors.fymApplied && (
                <p className="text-[10px] text-red-600 mt-1">{validationErrors.fymApplied}</p>
              )}
            </div>
          </div>
        </div>

        {/* SECTION 3: COMMERCIAL FERTILIZER STRATEGY */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
            <Layers className="w-4 h-4 text-emerald-600" />
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-800">
              3. Commercial Fertilizer Product Strategy (FCO 1985 Schedule I)
            </h4>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Option 1: DAP + Urea + MOP */}
            <div
              onClick={() => setStrategy('DAP_UREA_MOP')}
              className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                strategy === 'DAP_UREA_MOP'
                  ? 'border-emerald-600 bg-emerald-50/40 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">DAP + Urea + MOP</span>
                  {strategy === 'DAP_UREA_MOP' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <span className="text-[10px] font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 inline-block">
                  Standard Commercial Practice
                </span>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  Di-Ammonium Phosphate (18:46:0) supplies P₂O₅. Nitrogen contributed by DAP (18%) is dynamically
                  deducted from remaining urea requirements.
                </p>
              </div>
            </div>

            {/* Option 2: SSP + Urea + MOP */}
            <div
              onClick={() => setStrategy('SSP_UREA_MOP')}
              className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                strategy === 'SSP_UREA_MOP'
                  ? 'border-emerald-600 bg-emerald-50/40 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">SSP + Urea + MOP</span>
                  {strategy === 'SSP_UREA_MOP' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <span className="text-[10px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200 inline-block">
                  Straight + 11% Sulfur Benefit
                </span>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  Single Super Phosphate (0:16:0) provides available phosphate without adding nitrogen. Supplies ~11% S and
                  ~19% Ca.
                </p>
              </div>
            </div>

            {/* Option 3: NPK Complex */}
            <div
              onClick={() => setStrategy('NPK_COMPLEX')}
              className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${
                strategy === 'NPK_COMPLEX'
                  ? 'border-emerald-600 bg-emerald-50/40 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900">NPK Complex Grade</span>
                  {strategy === 'NPK_COMPLEX' && (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  )}
                </div>
                <span className="text-[10px] font-semibold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200 inline-block">
                  Complex Granular Grade
                </span>
                <p className="text-[11px] text-slate-500 mt-2 leading-relaxed">
                  High-analysis homogeneous complex fertilizer (e.g. 10:26:26, 12:32:16) with top-up Urea and MOP for
                  deficit balancing.
                </p>
              </div>
            </div>
          </div>

          {/* Complex Grade Dropdown (when NPK_COMPLEX selected) */}
          {strategy === 'NPK_COMPLEX' && (
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-2">
              <label htmlFor="fert-complex" className="block text-xs font-bold text-slate-800">
                Select FCO 1985 Statutory Complex Grade:
              </label>
              <select
                id="fert-complex"
                value={complexProductId}
                onChange={(e) => setComplexProductId(e.target.value)}
                disabled={isLoading}
                className="w-full sm:w-1/2 text-xs font-semibold rounded-xl border border-slate-300 bg-white px-3 py-2 text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-all cursor-pointer"
              >
                <option value="NPK_10_26_26">NPK Complex 10:26:26 (Balanced Potash)</option>
                <option value="NPK_12_32_16">NPK Complex 12:32:16 (High Phosphate)</option>
                <option value="NPK_20_20_0_13">Ammonium Phosphate Sulphate 20:20:0:13 (with 13% S)</option>
              </select>
              <p className="text-[11px] text-slate-500">
                Complex fertilizer is allocated to meet the primary limiting requirement. Deficits in N or K₂O are
                supplemented via Urea and MOP.
              </p>
            </div>
          )}
        </div>

        {/* Action Button Strip */}
        <div className="pt-4 border-t border-slate-200 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-2 text-slate-500 text-xs">
            <HelpCircle className="w-4 h-4 text-emerald-600" />
            <span>
              All calculations strictly adhere to ICAR STCR quadratic equations & UAS Bengaluru Package of Practices.
            </span>
          </div>

          <button
            type="submit"
            disabled={isLoading || metadataLoading}
            className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-700 hover:from-emerald-700 hover:to-teal-800 text-white font-bold text-xs shadow-sm hover:shadow transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Optimizing Nutrients & Products...</span>
              </>
            ) : (
              <>
                <FlaskConical className="w-4 h-4" />
                <span>Generate Fertilizer Recommendation</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
