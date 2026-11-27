import React from 'react';
import {
  Activity,
  AlertTriangle,
  CloudRain,
  FlaskConical,
  Bug,
  Calendar,
  Sparkles
} from 'lucide-react';
import { YieldInputsSummary } from '../../types/yield';

interface YieldInterpretationChartProps {
  crop: string;
  predictedYield: number; // in t/ha
  domainStatus: string;
  warnings: string[];
  interpretation: string;
  inputs: YieldInputsSummary;
}

/**
 * Graph 3: Yield Interpretation & Input Boundary Health Visualizer
 * Provides a comprehensive graphical breakdown of domain status, input envelopes,
 * boundary alert indicators, and clear plain-language agronomic meaning.
 */
export const YieldInterpretationChart: React.FC<YieldInterpretationChartProps> = ({
  crop,
  predictedYield,
  domainStatus,
  warnings,
  interpretation,
  inputs
}) => {
  const isOutOfDomain = domainStatus === 'out_of_domain';
  const hasWarnings = warnings && warnings.length > 0;

  // Evaluate boundary status for each input dimension
  const isRainfallLow = inputs.annual_rainfall_mm < 300;
  const isRainfallHigh = inputs.annual_rainfall_mm > 4500;
  const isFertilizerHigh = inputs.fertilizer_rate_kg_ha > 300;
  const isPesticideHigh = inputs.pesticide_rate_kg_ha > 1.5;
  const isYearExtrapolated = inputs.crop_year > 2025;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4 overflow-hidden">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-emerald-50 text-emerald-700">
            <Activity className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-800">Graph 3: Domain Health & Agronomic Interpretation</h3>
            <p className="text-[10px] text-slate-500">Multi-factor validation for {crop} ({predictedYield.toFixed(2)} t/ha)</p>
          </div>
        </div>

        {/* Domain Status Badge */}
        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full flex items-center gap-1.5 border ${
            isOutOfDomain
              ? 'bg-amber-50 text-amber-800 border-amber-300'
              : 'bg-emerald-50 text-emerald-800 border-emerald-300'
          }`}
        >
          <span
            className={`w-2 h-2 rounded-full ${
              isOutOfDomain ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'
            }`}
          />
          {isOutOfDomain ? 'Out of Domain (Extrapolation Warning)' : 'In-Domain (High Empirical Confidence)'}
        </span>
      </div>

      {/* 4-Factor Agro-Climatic Boundary Matrix */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-[11px] font-bold text-slate-700">
          <span>Agro-Climatic Input Boundary Matrix</span>
          <span className="text-[10px] text-slate-400 font-normal">Evaluated against historical training bounds</span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          {/* Tile 1: Rainfall */}
          <div
            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
              isRainfallLow || isRainfallHigh
                ? 'bg-amber-50/60 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200/80 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <CloudRain className="w-3 h-3 text-blue-500" />
                <span>Precipitation</span>
              </span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                  isRainfallLow || isRainfallHigh ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {isRainfallLow ? 'Low Rain' : isRainfallHigh ? 'Excess' : 'Normal'}
              </span>
            </div>
            <div className="font-extrabold text-sm text-slate-900">
              {inputs.annual_rainfall_mm.toFixed(0)} <span className="text-[10px] font-normal text-slate-500">mm</span>
            </div>
            <div className="text-[10px] text-slate-400">Normal: 300–4500 mm</div>
          </div>

          {/* Tile 2: Fertilizer */}
          <div
            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
              isFertilizerHigh
                ? 'bg-amber-50/60 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200/80 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <FlaskConical className="w-3 h-3 text-amber-500" />
                <span>Fertilizer Rate</span>
              </span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                  isFertilizerHigh ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {isFertilizerHigh ? 'Intensive' : 'Standard'}
              </span>
            </div>
            <div className="font-extrabold text-sm text-slate-900">
              {inputs.fertilizer_rate_kg_ha.toFixed(1)}{' '}
              <span className="text-[10px] font-normal text-slate-500">kg/ha</span>
            </div>
            <div className="text-[10px] text-slate-400">Baseline median ~137</div>
          </div>

          {/* Tile 3: Pesticide */}
          <div
            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
              isPesticideHigh
                ? 'bg-amber-50/60 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200/80 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <Bug className="w-3 h-3 text-rose-500" />
                <span>Pesticide Rate</span>
              </span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                  isPesticideHigh ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {isPesticideHigh ? 'Elevated' : 'Safe Range'}
              </span>
            </div>
            <div className="font-extrabold text-sm text-slate-900">
              {inputs.pesticide_rate_kg_ha.toFixed(2)}{' '}
              <span className="text-[10px] font-normal text-slate-500">kg/ha</span>
            </div>
            <div className="text-[10px] text-slate-400">National avg ~0.27</div>
          </div>

          {/* Tile 4: Year Horizon */}
          <div
            className={`p-2.5 rounded-xl border text-xs space-y-1 ${
              isYearExtrapolated
                ? 'bg-amber-50/60 border-amber-200 text-amber-900'
                : 'bg-slate-50 border-slate-200/80 text-slate-800'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-500 flex items-center gap-1">
                <Calendar className="w-3 h-3 text-purple-500" />
                <span>Crop Year</span>
              </span>
              <span
                className={`text-[9px] font-bold px-1.5 py-0.2 rounded ${
                  isYearExtrapolated ? 'bg-amber-100 text-amber-800' : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {isYearExtrapolated ? 'Forward Proj.' : 'Historical'}
              </span>
            </div>
            <div className="font-extrabold text-sm text-slate-900">{inputs.crop_year}</div>
            <div className="text-[10px] text-slate-400">Trained up to 2025</div>
          </div>
        </div>
      </div>

      {/* Warnings Banner (If Triggered) */}
      {hasWarnings && (
        <div className="p-3.5 rounded-xl bg-amber-50/90 border border-amber-200/80 space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>Boundary Alerts Active:</span>
          </div>
          <ul className="list-disc list-inside text-[11px] text-amber-800 space-y-1 pl-1">
            {warnings.map((warn, i) => (
              <li key={i}>{warn}</li>
            ))}
          </ul>
        </div>
      )}

      {/* Agronomic Interpretation Paragraph */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 flex items-start gap-3">
        <div className="p-1 rounded-lg bg-forest-100 text-forest-700 shrink-0 mt-0.5">
          <Sparkles className="w-4 h-4" />
        </div>
        <div className="space-y-1 text-xs">
          <div className="font-bold text-slate-900">Agronomic Insight:</div>
          <p className="text-slate-600 leading-relaxed">{interpretation}</p>
        </div>
      </div>
    </div>
  );
};
