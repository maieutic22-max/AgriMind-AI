import React from 'react';
import { BarChart3, CheckCircle2, HelpCircle } from 'lucide-react';

interface ReferenceRange {
  min: number;
  max: number;
  description?: string;
}

interface YieldComparisonChartProps {
  crop: string;
  predictedYield: number; // in t/ha
  referenceRange?: ReferenceRange | null;
}

/**
 * Graph 2: Crop Yield Comparison
 * Displays a side-by-side comparative visualization between the predicted yield and
 * verified historical/reference yield ranges ONLY when reliable data exists from the backend.
 * Never invents historical data or uses random values.
 */
export const YieldComparisonChart: React.FC<YieldComparisonChartProps> = ({
  crop,
  predictedYield,
  referenceRange
}) => {
  const hasReference = !!referenceRange && referenceRange.max > referenceRange.min;

  // Compute maximum comparison scale for responsive bar percentages
  const maxBarValue = hasReference
    ? Math.max(predictedYield, referenceRange.max) * 1.2
    : predictedYield * 1.35;

  const getWidthPercent = (val: number) => {
    return Math.min(100, Math.max(5, (val / maxBarValue) * 100));
  };

  const refMid = hasReference ? (referenceRange.min + referenceRange.max) / 2 : 0;
  const diffFromMid = hasReference
    ? (((predictedYield - refMid) / refMid) * 100).toFixed(1)
    : null;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-50 text-blue-700">
            <BarChart3 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-800">Graph 2: Crop Yield Comparison</h3>
            <p className="text-[10px] text-slate-500">
              {hasReference
                ? `Benchmark comparative audit against regional agronomic normals`
                : `Predicted harvest yield (No synthetic comparisons)`}
            </p>
          </div>
        </div>
        <span
          className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
            hasReference
              ? 'text-blue-700 bg-blue-50 border-blue-200/80'
              : 'text-slate-600 bg-slate-50 border-slate-200'
          }`}
        >
          {hasReference ? 'Benchmark Verified' : 'Single Metric'}
        </span>
      </div>

      {/* Comparison Bars */}
      <div className="py-4 space-y-4">
        {/* Row 1: Predicted Harvest Yield */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full bg-forest-600 shrink-0" />
              <span className="font-extrabold text-slate-900">Predicted Yield (Model Output)</span>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="font-black text-forest-700 text-sm">{predictedYield.toFixed(2)}</span>
              <span className="text-[10px] font-medium text-slate-500">t/ha</span>
            </div>
          </div>
          <div className="h-4 w-full bg-slate-100 rounded-full overflow-hidden p-0.5">
            <div
              className="h-full bg-linear-to-r from-forest-500 to-forest-700 rounded-full transition-all duration-1000 ease-out shadow-xs"
              style={{ width: `${getWidthPercent(predictedYield)}%` }}
            />
          </div>
        </div>

        {/* Rows 2, 3, 4: Historical Reference Benchmarks (ONLY IF RELIABLE DATA EXISTS) */}
        {hasReference ? (
          <div className="space-y-3 pt-2 border-t border-dashed border-slate-100">
            {/* Typical Midpoint */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-blue-500 shrink-0" />
                  <span className="font-bold text-slate-700">Agronomic Benchmark Normal</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-blue-700">{refMid.toFixed(2)}</span>
                  <span className="text-[10px] font-medium text-slate-500">t/ha</span>
                </div>
              </div>
              <div className="h-3 w-full bg-slate-100 rounded-full overflow-hidden p-0.5">
                <div
                  className="h-full bg-blue-400 rounded-full transition-all duration-1000 ease-out"
                  style={{ width: `${getWidthPercent(refMid)}%` }}
                />
              </div>
            </div>

            {/* Typical Lower Bound */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-amber-400 shrink-0" />
                  <span className="text-slate-600 font-medium">Historical Lower Range (Moisture Stress)</span>
                </div>
                <span className="font-semibold text-slate-700">{referenceRange.min.toFixed(2)} t/ha</span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-amber-300 rounded-full"
                  style={{ width: `${getWidthPercent(referenceRange.min)}%` }}
                />
              </div>
            </div>

            {/* Typical Upper Bound */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px]">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-emerald-400 shrink-0" />
                  <span className="text-slate-600 font-medium">Historical Upper Range (High Input / Rain)</span>
                </div>
                <span className="font-semibold text-slate-700">{referenceRange.max.toFixed(2)} t/ha</span>
              </div>
              <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                <div
                  className="h-full bg-emerald-300 rounded-full"
                  style={{ width: `${getWidthPercent(referenceRange.max)}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          /* When NO reliable historical reference data exists */
          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 text-slate-600 text-xs space-y-1.5">
            <div className="flex items-center gap-2 font-bold text-slate-700">
              <HelpCircle className="w-4 h-4 text-slate-400 shrink-0" />
              <span>Reference Data Notice</span>
            </div>
            <p className="text-[11px] text-slate-500 leading-relaxed">
              Verified historical crop benchmark interval is currently unavailable in the database for{' '}
              <strong>{crop}</strong>. In accordance with scientific integrity guidelines, AgriMind AI shows
              only the empirical model prediction without fabricated comparison baselines.
            </p>
          </div>
        )}
      </div>

      {/* Footer / Delta Analysis */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px]">
        {hasReference ? (
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
            <span className="text-slate-600 font-medium">
              Variance vs Midpoint:{' '}
              <strong className={Number(diffFromMid) >= 0 ? 'text-emerald-700' : 'text-amber-700'}>
                {Number(diffFromMid) >= 0 ? `+${diffFromMid}%` : `${diffFromMid}%`}
              </strong>
            </span>
          </div>
        ) : (
          <span className="text-slate-400 font-medium">Single Metric Mode (Honest Grounding)</span>
        )}
        <span className="text-[10px] text-slate-400 font-mono">Unit: metric t/ha</span>
      </div>
    </div>
  );
};
