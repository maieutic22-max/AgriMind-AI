import React, { useState } from 'react';
import { Sprout, Thermometer, Droplets, FlaskConical, AlertTriangle, Sparkles, Loader2 } from 'lucide-react';
import { CropRecommendationRequest } from '../../types/crops';

interface CropRecommendationFormProps {
  onSubmit: (data: CropRecommendationRequest) => Promise<void>;
  isLoading: boolean;
  error?: string | null;
}

interface FormState {
  nitrogen: string;
  phosphorus: string;
  potassium: string;
  temperature: string;
  humidity: string;
  ph: string;
  rainfall: string;
}

interface FormErrors {
  nitrogen?: string;
  phosphorus?: string;
  potassium?: string;
  temperature?: string;
  humidity?: string;
  ph?: string;
  rainfall?: string;
}

const PRESETS = [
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
  const [formData, setFormData] = useState<FormState>({
    nitrogen: '',
    phosphorus: '',
    potassium: '',
    temperature: '',
    humidity: '',
    ph: '',
    rainfall: ''
  });

  const [errors, setErrors] = useState<FormErrors>({});

  const validate = (): boolean => {
    const newErrors: FormErrors = {};

    const n = parseFloat(formData.nitrogen);
    if (isNaN(n) || formData.nitrogen.trim() === '') {
      newErrors.nitrogen = 'Nitrogen (N) is required';
    } else if (n < 0 || n > 300) {
      newErrors.nitrogen = 'Must be between 0 and 300 kg/ha';
    }

    const p = parseFloat(formData.phosphorus);
    if (isNaN(p) || formData.phosphorus.trim() === '') {
      newErrors.phosphorus = 'Phosphorus (P) is required';
    } else if (p < 0 || p > 300) {
      newErrors.phosphorus = 'Must be between 0 and 300 kg/ha';
    }

    const k = parseFloat(formData.potassium);
    if (isNaN(k) || formData.potassium.trim() === '') {
      newErrors.potassium = 'Potassium (K) is required';
    } else if (k < 0 || k > 300) {
      newErrors.potassium = 'Must be between 0 and 300 kg/ha';
    }

    const temp = parseFloat(formData.temperature);
    if (isNaN(temp) || formData.temperature.trim() === '') {
      newErrors.temperature = 'Temperature is required';
    } else if (temp < -10 || temp > 60) {
      newErrors.temperature = 'Must be between -10°C and 60°C';
    }

    const hum = parseFloat(formData.humidity);
    if (isNaN(hum) || formData.humidity.trim() === '') {
      newErrors.humidity = 'Humidity is required';
    } else if (hum < 0 || hum > 100) {
      newErrors.humidity = 'Must be between 0% and 100%';
    }

    const ph = parseFloat(formData.ph);
    if (isNaN(ph) || formData.ph.trim() === '') {
      newErrors.ph = 'Soil pH is required';
    } else if (ph < 0 || ph > 14) {
      newErrors.ph = 'pH must be between 0.0 and 14.0';
    }

    const rain = parseFloat(formData.rainfall);
    if (isNaN(rain) || formData.rainfall.trim() === '') {
      newErrors.rainfall = 'Rainfall is required';
    } else if (rain < 0 || rain > 2000) {
      newErrors.rainfall = 'Must be between 0 and 2000 mm';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (errors[name as keyof FormErrors]) {
      setErrors((prev) => ({ ...prev, [name]: undefined }));
    }
  };

  const handleApplyPreset = (presetData: FormState) => {
    setFormData(presetData);
    setErrors({});
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;

    await onSubmit({
      nitrogen: parseFloat(formData.nitrogen),
      phosphorus: parseFloat(formData.phosphorus),
      potassium: parseFloat(formData.potassium),
      temperature: parseFloat(formData.temperature),
      humidity: parseFloat(formData.humidity),
      ph: parseFloat(formData.ph),
      rainfall: parseFloat(formData.rainfall)
    });
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* Header */}
      <div className="p-5 border-b border-slate-100 bg-slate-50/50 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 rounded-xl bg-forest-50 text-forest-700 border border-forest-100">
            <Sprout className="w-5 h-5 text-forest-700" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">Crop Suitability Predictor</h3>
            <p className="text-xs text-slate-500">
              Enter your soil laboratory test card values and local meteorological parameters.
            </p>
          </div>
        </div>

        {/* Preset helper buttons */}
        <div className="flex items-center gap-1.5 flex-wrap">
          <span className="text-[11px] text-slate-400 font-medium mr-1 flex items-center gap-1">
            <Sparkles className="w-3 h-3 text-amber-500" /> Quick Profiles:
          </span>
          {PRESETS.map((p) => (
            <button
              key={p.name}
              type="button"
              onClick={() => handleApplyPreset(p.data)}
              className="px-2.5 py-1 text-[11px] font-semibold bg-white border border-slate-200 hover:border-forest-600 hover:text-forest-800 text-slate-700 rounded-lg shadow-2xs transition-colors"
              title={`Load ${p.name} test values`}
            >
              {p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Form Content */}
      <form onSubmit={handleSubmit} className="p-6 space-y-6">
        {error && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3 text-xs text-rose-800">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Recommendation Error</p>
              <p className="text-rose-700 mt-0.5">{error}</p>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Section 1: Soil Chemistry */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <FlaskConical className="w-4 h-4 text-forest-700" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                1. Soil Chemical Properties
              </h4>
            </div>

            {/* Nitrogen (N) */}
            <div>
              <label htmlFor="nitrogen" className="block text-xs font-semibold text-slate-700 mb-1">
                Nitrogen (N) <span className="text-slate-400 font-normal">(kg/ha)</span>
              </label>
              <input
                id="nitrogen"
                name="nitrogen"
                type="number"
                step="any"
                placeholder="e.g. 90"
                value={formData.nitrogen}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.nitrogen ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.nitrogen ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.nitrogen}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Typical agricultural range: 0 – 140 kg/ha</p>
              )}
            </div>

            {/* Phosphorus (P) */}
            <div>
              <label htmlFor="phosphorus" className="block text-xs font-semibold text-slate-700 mb-1">
                Phosphorus (P) <span className="text-slate-400 font-normal">(kg/ha)</span>
              </label>
              <input
                id="phosphorus"
                name="phosphorus"
                type="number"
                step="any"
                placeholder="e.g. 42"
                value={formData.phosphorus}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.phosphorus ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.phosphorus ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.phosphorus}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Typical agricultural range: 5 – 145 kg/ha</p>
              )}
            </div>

            {/* Potassium (K) */}
            <div>
              <label htmlFor="potassium" className="block text-xs font-semibold text-slate-700 mb-1">
                Potassium (K) <span className="text-slate-400 font-normal">(kg/ha)</span>
              </label>
              <input
                id="potassium"
                name="potassium"
                type="number"
                step="any"
                placeholder="e.g. 43"
                value={formData.potassium}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.potassium ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.potassium ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.potassium}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Typical agricultural range: 5 – 205 kg/ha</p>
              )}
            </div>

            {/* Soil pH */}
            <div>
              <label htmlFor="ph" className="block text-xs font-semibold text-slate-700 mb-1">
                Soil pH <span className="text-slate-400 font-normal">(Chemical scale 0 – 14)</span>
              </label>
              <input
                id="ph"
                name="ph"
                type="number"
                step="0.01"
                placeholder="e.g. 6.5"
                value={formData.ph}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.ph ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.ph ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.ph}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Neutral: 6.5 – 7.5 · Acidic: &lt;6.0 · Alkaline: &gt;7.5</p>
              )}
            </div>
          </div>

          {/* Section 2: Micro-Climate & Meteorology */}
          <div className="space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-slate-100">
              <Thermometer className="w-4 h-4 text-forest-700" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                2. Weather & Micro-Climate
              </h4>
            </div>

            {/* Temperature */}
            <div>
              <label htmlFor="temperature" className="block text-xs font-semibold text-slate-700 mb-1">
                Ambient Temperature <span className="text-slate-400 font-normal">(°C)</span>
              </label>
              <input
                id="temperature"
                name="temperature"
                type="number"
                step="0.1"
                placeholder="e.g. 20.8"
                value={formData.temperature}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.temperature ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.temperature ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.temperature}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Valid range: -10°C to 60°C</p>
              )}
            </div>

            {/* Relative Humidity */}
            <div>
              <label htmlFor="humidity" className="block text-xs font-semibold text-slate-700 mb-1">
                Relative Humidity <span className="text-slate-400 font-normal">(%)</span>
              </label>
              <input
                id="humidity"
                name="humidity"
                type="number"
                step="0.1"
                placeholder="e.g. 82.0"
                value={formData.humidity}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.humidity ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.humidity ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.humidity}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Valid range: 0% to 100%</p>
              )}
            </div>

            {/* Rainfall */}
            <div>
              <label htmlFor="rainfall" className="block text-xs font-semibold text-slate-700 mb-1">
                Seasonal Precipitation / Rainfall <span className="text-slate-400 font-normal">(mm)</span>
              </label>
              <input
                id="rainfall"
                name="rainfall"
                type="number"
                step="0.1"
                placeholder="e.g. 202.9"
                value={formData.rainfall}
                onChange={handleChange}
                disabled={isLoading}
                className={`w-full px-3.5 py-2 text-xs rounded-xl border bg-slate-50/30 focus:bg-white focus:outline-none focus:ring-2 focus:ring-forest-600/20 transition-all ${
                  errors.rainfall ? 'border-rose-400 ring-rose-100' : 'border-slate-200'
                }`}
              />
              {errors.rainfall ? (
                <p className="text-[11px] text-rose-600 mt-1">{errors.rainfall}</p>
              ) : (
                <p className="text-[10px] text-slate-400 mt-1">Valid range: 0 to 2000 mm</p>
              )}
            </div>

            {/* Quick summary advice */}
            <div className="p-3 rounded-xl bg-forest-50/60 border border-forest-100 text-slate-600 text-[11px] flex items-center gap-2">
              <Droplets className="w-4 h-4 text-forest-700 shrink-0" />
              <span>
                Accurate soil pH and rainfall values improve recommendation precision by over 35%.
              </span>
            </div>
          </div>
        </div>

        {/* Submit Button */}
        <div className="pt-2 border-t border-slate-100 flex items-center justify-end">
          <button
            type="submit"
            disabled={isLoading}
            className="w-full sm:w-auto px-6 py-2.5 bg-forest-800 hover:bg-forest-900 active:bg-forest-950 text-white rounded-xl text-xs font-bold transition-all shadow-sm flex items-center justify-center gap-2 disabled:opacity-60 cursor-pointer disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Evaluating Agricultural Model...</span>
              </>
            ) : (
              <>
                <Sprout className="w-4 h-4 text-agri-400" />
                <span>Get Crop Recommendation</span>
              </>
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
