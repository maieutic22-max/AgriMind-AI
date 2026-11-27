import React from 'react';
import {
  TrendingUp,
  RotateCcw,
  AlertTriangle,
  CheckCircle2,
  Calendar,
  CloudRain,
  FlaskConical,
  Bug,
  Info,
  Clock,
  ShieldCheck,
  MapPin,
  Navigation
} from 'lucide-react';
import { CropYieldData } from '../../types/yield';
import { YieldGaugeChart } from './YieldGaugeChart';
import { YieldComparisonChart } from './YieldComparisonChart';
import { YieldInterpretationChart } from './YieldInterpretationChart';

interface CropYieldResultsProps {
  data: CropYieldData;
  onReset: () => void;
  detectedLocationLabel?: string | null;
}

/**
 * Parses the verified historical benchmark range (min - max t/ha) directly from the backend's
 * agronomic interpretation string. Returns null if the crop has no verified benchmark in the database.
 */
function parseAgronomicRange(interpretation: string): { min: number; max: number } | null {
  if (!interpretation) return null;
  const match = interpretation.match(/(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)\s*t\/ha/);
  if (match) {
    const min = parseFloat(match[1]);
    const max = parseFloat(match[2]);
    if (!isNaN(min) && !isNaN(max) && max > min) {
      return { min, max };
    }
  }
  return null;
}

export const CropYieldResults: React.FC<CropYieldResultsProps> = ({
  data,
  onReset,
  detectedLocationLabel
}) => {
  const isOutOfDomain = data.domain_status === 'out_of_domain';

  // Approximate quintals per acre for local Indian farmer convenience
  // 1 tonne = 10 quintals; 1 hectare = 2.471 acres => 1 t/ha ≈ 4.047 quintals/acre
  const quintalsPerAcre = (data.predicted_yield * 4.047).toFixed(1);

  // Extract verified historical reference range if available in the model's knowledge base
  const referenceRange = parseAgronomicRange(data.interpretation);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* ------------------------------------------------------------- */}
      {/* 1. PREDICTED YIELD — LARGE, CLEAR NUMERICAL VALUE & 2. LOCATION */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border-2 border-forest-600/30 p-6 sm:p-8 shadow-md relative overflow-hidden">
        {/* Subtle decorative background glow */}
        <div className="absolute top-0 right-0 w-80 h-80 bg-forest-50/50 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            {/* Top metadata tags */}
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-forest-700 bg-forest-50 px-2.5 py-1 rounded-full border border-forest-200/60 flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-forest-600" />
                Predicted Harvest Yield
              </span>
              <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full">
                {data.crop} ({data.season} · {data.crop_year})
              </span>
              <span
                className={`text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1 border ${
                  isOutOfDomain
                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                    : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                }`}
              >
                {isOutOfDomain ? (
                  <>
                    <AlertTriangle className="w-3 h-3 text-amber-600" />
                    <span>Out of Historical Domain</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                    <span>Empirical In-Domain</span>
                  </>
                )}
              </span>
            </div>

            {/* 1. Large, Clear Numerical Value */}
            <div className="pt-2 flex items-baseline gap-3">
              <span className="text-4xl sm:text-6xl font-black text-slate-900 tracking-tight">
                {data.predicted_yield.toFixed(2)}
              </span>
              <div className="flex flex-col">
                <span className="text-sm font-bold text-slate-700 uppercase tracking-wide">
                  {data.unit}
                </span>
                <span className="text-xs text-slate-500 font-medium">
                  ≈ {quintalsPerAcre} quintals / acre
                </span>
              </div>
            </div>

            {/* 2. Crop and Detected/Manual Location */}
            <div className="flex flex-wrap items-center gap-2 pt-1 text-xs text-slate-600">
              <div className="flex items-center gap-1.5 font-medium bg-slate-50 border border-slate-200/80 px-2.5 py-1 rounded-lg">
                <MapPin className="w-3.5 h-3.5 text-forest-600" />
                <span>
                  Location: <strong>{data.state}</strong>
                </span>
                {detectedLocationLabel && (
                  <span className="text-[10px] text-forest-700 bg-forest-50 px-1.5 py-0.2 rounded font-bold border border-forest-200/60 flex items-center gap-1">
                    <Navigation className="w-2.5 h-2.5" />
                    {detectedLocationLabel}
                  </span>
                )}
              </div>
              <span className="text-slate-300">•</span>
              <span className="text-slate-500">
                Model: <strong>{data.model_name} (v{data.model_version})</strong>
              </span>
            </div>
          </div>

          {/* Reset / Test New Inputs Action */}
          <div className="flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-3 border-t sm:border-t-0 pt-4 sm:pt-0 border-slate-100">
            <button
              onClick={onReset}
              className="px-4 py-2.5 rounded-xl border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs shadow-2xs transition-all flex items-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5 text-slate-500" />
              <span>Test New Inputs</span>
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 3. PREDICTED YIELD GRAPH & 4. COMPARISON GRAPH */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* 3. Predicted Yield Graph */}
        <YieldGaugeChart
          crop={data.crop}
          predictedYield={data.predicted_yield}
          unit={data.unit}
          quintalsPerAcre={quintalsPerAcre}
          typicalMax={referenceRange?.max ? referenceRange.max * 1.3 : undefined}
        />

        {/* 4. Comparison Graph (Only When Valid Reference Data Exists, or Single Metric) */}
        <YieldComparisonChart
          crop={data.crop}
          predictedYield={data.predicted_yield}
          referenceRange={referenceRange}
        />
      </div>

      {/* ------------------------------------------------------------- */}
      {/* 5. DOMAIN STATUS & BOUNDARY WARNINGS */}
      {/* ------------------------------------------------------------- */}
      <YieldInterpretationChart
        crop={data.crop}
        predictedYield={data.predicted_yield}
        domainStatus={data.domain_status}
        warnings={data.warnings}
        interpretation={data.interpretation}
        inputs={data.inputs_summary}
      />

      {/* ------------------------------------------------------------- */}
      {/* 6. AGRONOMIC INTERPRETATION & TIMING CONTEXT */}
      {/* ------------------------------------------------------------- */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Agronomic Interpretation Detail */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <div className="p-1.5 rounded-lg bg-forest-50 text-forest-700">
              <Info className="w-4 h-4" />
            </div>
            <span>Agronomic Benchmark Interpretation</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {data.interpretation}
          </p>
        </div>

        {/* Prediction Timing Limitation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
              <Clock className="w-4 h-4" />
            </div>
            <span>Prediction Timing & Usage Context</span>
          </div>
          <p className="text-xs text-slate-600 leading-relaxed">
            {data.timing_limitation}
          </p>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SECTION 7: INPUT CONDITIONS AUDIT TABLE */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-2xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
            <span>Evaluated Input Features (Leakage-Free)</span>
          </div>
          <span className="text-[10px] text-slate-400">Production strictly excluded</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 mb-1">
              <CloudRain className="w-3 h-3 text-blue-500" />
              <span>Annual Rainfall</span>
            </div>
            <div className="text-sm font-bold text-slate-800">
              {data.inputs_summary.annual_rainfall_mm} <span className="text-[10px] font-normal text-slate-500">mm</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 mb-1">
              <FlaskConical className="w-3 h-3 text-amber-500" />
              <span>Fertilizer Rate</span>
            </div>
            <div className="text-sm font-bold text-slate-800">
              {data.inputs_summary.fertilizer_rate_kg_ha} <span className="text-[10px] font-normal text-slate-500">kg/ha</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 mb-1">
              <Bug className="w-3 h-3 text-rose-500" />
              <span>Pesticide Rate</span>
            </div>
            <div className="text-sm font-bold text-slate-800">
              {data.inputs_summary.pesticide_rate_kg_ha} <span className="text-[10px] font-normal text-slate-500">kg/ha</span>
            </div>
          </div>

          <div className="p-3 rounded-xl bg-slate-50 border border-slate-100">
            <div className="flex items-center gap-1.5 text-[10px] font-semibold text-slate-500 mb-1">
              <Calendar className="w-3 h-3 text-purple-500" />
              <span>Crop Year</span>
            </div>
            <div className="text-sm font-bold text-slate-800">
              {data.inputs_summary.crop_year}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
