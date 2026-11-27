import React from 'react';
import { TrendingUp, Award, Gauge } from 'lucide-react';

interface YieldGaugeChartProps {
  crop: string;
  predictedYield: number; // in t/ha
  unit: string;
  quintalsPerAcre: string;
  typicalMax?: number; // optional upper scale for the crop
}

/**
 * Graph 1: Predicted Crop Yield
 * Displays the predicted harvest yield prominently using an SVG gauge-style radial visualization,
 * responsive indicators, and clear unit badges.
 */
export const YieldGaugeChart: React.FC<YieldGaugeChartProps> = ({
  crop,
  predictedYield,
  unit,
  quintalsPerAcre,
  typicalMax
}) => {
  // Determine scale maximum based on crop biology or general ceiling
  const maxScale = Math.max(
    typicalMax || 10.0,
    Math.ceil((predictedYield * 1.35) / 5) * 5,
    5.0
  );

  // Percentage of gauge filled (clamped between 3% and 100%)
  const percentage = Math.min(100, Math.max(3, (predictedYield / maxScale) * 100));

  // Semi-circle SVG gauge calculation
  // Radius = 85, Center = (110, 110)
  // Circumference of semi-circle = Math.PI * 85 ≈ 267.03
  const radius = 80;
  const circumference = Math.PI * radius;
  const strokeDashoffset = circumference - (percentage / 100) * circumference;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs relative overflow-hidden flex flex-col justify-between">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-100 pb-3">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-forest-50 text-forest-700">
            <Gauge className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-xs font-bold text-slate-800">Graph 1: Predicted Harvest Yield</h3>
            <p className="text-[10px] text-slate-500">Continuous biometric output for {crop}</p>
          </div>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700 bg-forest-50 border border-forest-200/80 px-2 py-0.5 rounded-full">
          ML Gauge
        </span>
      </div>

      {/* Main Gauge Visual */}
      <div className="py-4 flex flex-col items-center justify-center relative">
        <svg
          viewBox="0 0 220 135"
          className="w-56 h-36 max-w-full drop-shadow-xs"
          role="img"
          aria-label={`Yield Gauge: ${predictedYield.toFixed(2)} ${unit}`}
        >
          <defs>
            <linearGradient id="yieldGaugeGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#10b981" />
              <stop offset="60%" stopColor="#059669" />
              <stop offset="100%" stopColor="#047857" />
            </linearGradient>
            <linearGradient id="gaugeTrackGradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#f1f5f9" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>
          </defs>

          {/* Background Semi-Circle Track */}
          <path
            d="M 30,115 A 80,80 0 0,1 190,115"
            fill="none"
            stroke="url(#gaugeTrackGradient)"
            strokeWidth="18"
            strokeLinecap="round"
          />

          {/* Active Yield Arc */}
          <path
            d="M 30,115 A 80,80 0 0,1 190,115"
            fill="none"
            stroke="url(#yieldGaugeGradient)"
            strokeWidth="18"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={strokeDashoffset}
            className="transition-all duration-1000 ease-out"
          />

          {/* Scale labels */}
          <text x="25" y="132" fontSize="9" fontWeight="700" fill="#94a3b8" textAnchor="middle">
            0
          </text>
          <text x="110" y="32" fontSize="9" fontWeight="700" fill="#94a3b8" textAnchor="middle">
            {(maxScale / 2).toFixed(1)}
          </text>
          <text x="195" y="132" fontSize="9" fontWeight="700" fill="#94a3b8" textAnchor="middle">
            {maxScale.toFixed(0)} {unit.includes('tonne') ? 't/ha' : ''}
          </text>

          {/* Central Yield Readout */}
          <text x="110" y="90" fontSize="26" fontWeight="900" fill="#0f172a" textAnchor="middle" letterSpacing="-0.5">
            {predictedYield.toFixed(2)}
          </text>
          <text x="110" y="106" fontSize="10" fontWeight="700" fill="#475569" textAnchor="middle">
            tonnes / hectare
          </text>
        </svg>

        {/* Dual Unit Pill */}
        <div className="flex items-center gap-2 mt-1 px-3 py-1 bg-slate-50 border border-slate-200/80 rounded-full text-xs text-slate-700">
          <Award className="w-3.5 h-3.5 text-forest-600" />
          <span className="font-medium text-slate-500">Imperial Equivalent:</span>
          <span className="font-bold text-slate-800">≈ {quintalsPerAcre} q/acre</span>
        </div>
      </div>

      {/* Footer scale note */}
      <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span className="flex items-center gap-1.5">
          <TrendingUp className="w-3.5 h-3.5 text-forest-600" />
          <span>Yield Gauge Position: <strong>{percentage.toFixed(0)}%</strong> of max envelope</span>
        </span>
        <span className="text-slate-400 font-medium">Scale ceiling: {maxScale} t/ha</span>
      </div>
    </div>
  );
};
