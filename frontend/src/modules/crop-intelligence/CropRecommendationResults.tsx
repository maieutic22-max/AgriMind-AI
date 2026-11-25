import React, { useState } from 'react';
import {
  Sprout,
  Info,
  RotateCcw,
  SlidersHorizontal,
  ShieldCheck
} from 'lucide-react';
import { CropRecommendationData, CropSuitabilityItem } from '../../types/crops';

interface CropRecommendationResultsProps {
  data: CropRecommendationData;
  onReset: () => void;
}

export const CropRecommendationResults: React.FC<CropRecommendationResultsProps> = ({
  data,
  onReset
}) => {
  const [viewCount, setViewCount] = useState<3 | 5>(5);

  const getSuitabilityColor = (tier: string) => {
    switch (tier) {
      case 'High Suitability':
        return {
          bg: 'bg-emerald-50 text-emerald-800 border-emerald-200',
          dot: 'bg-emerald-500',
          bar: 'bg-emerald-600'
        };
      case 'Moderate Suitability':
        return {
          bg: 'bg-amber-50 text-amber-800 border-amber-200',
          dot: 'bg-amber-500',
          bar: 'bg-amber-500'
        };
      case 'Low Suitability':
        return {
          bg: 'bg-slate-100 text-slate-700 border-slate-200',
          dot: 'bg-slate-400',
          bar: 'bg-slate-400'
        };
      default: // Not Recommended
        return {
          bg: 'bg-rose-50 text-rose-700 border-rose-200',
          dot: 'bg-rose-400',
          bar: 'bg-rose-300'
        };
    }
  };

  const topCrop = data.top_crop;
  const recommendationsToDisplay =
    viewCount === 3 ? data.top_3_recommendations : data.top_5_recommendations;

  return (
    <div className="space-y-6">
      {/* ------------------------------------------------------------- */}
      {/* SECTION A: BEST RECOMMENDATION (PRIMARY RESULT) */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border-2 border-forest-600/30 p-6 shadow-md relative overflow-hidden">
        {/* Decorative corner accent */}
        <div className="absolute top-0 right-0 w-36 h-36 bg-forest-50/70 rounded-bl-full -mr-6 -mt-6 pointer-events-none" />

        <div className="relative z-10 flex flex-col md:flex-row md:items-start justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="flex items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold tracking-wider uppercase bg-forest-800 text-white shadow-2xs">
                #1 Ranked Choice
              </span>
              <span
                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                  getSuitabilityColor(topCrop.suitability).bg
                }`}
              >
                {topCrop.suitability}
              </span>
              <span className="text-[11px] text-slate-400 font-medium">
                Evaluated: {new Date(data.evaluated_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>

            <div>
              <h2 className="text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
                <Sprout className="w-7 h-7 text-forest-700" />
                {topCrop.crop_name}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Evaluated using {data.model_name} (Multi-Class Random Forest Model v{data.model_version})
              </p>
            </div>

            {/* Agronomic Explanation Card */}
            <div className="p-4 rounded-xl bg-forest-50/70 border border-forest-100 text-slate-800 text-xs leading-relaxed">
              <p className="font-bold text-forest-900 mb-1 flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-forest-700" />
                Agronomic Rationale & Environmental Fit
              </p>
              <p>{topCrop.agronomic_reason}</p>
            </div>

            {/* Input Echo Pills & Resolution Transparency */}
            <div className="pt-1 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">
                  Evaluated Parameters
                </span>
                {data.resolution_mode === 'auto_resolved' ? (
                  <span className="text-[10px] font-bold text-emerald-800 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                    🌾 Auto-Resolved (Weather API + Soil Health Card)
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-slate-700 bg-slate-100 px-2.5 py-0.5 rounded-full border border-slate-200">
                    🧪 Manual Laboratory Override
                  </span>
                )}
              </div>

              {data.resolved_sources && (data.resolved_sources.weather || data.resolved_sources.soil) && (
                <div className="text-[10px] text-slate-500 bg-slate-50 px-3 py-1.5 rounded-lg border border-slate-100 space-y-0.5">
                  {data.resolved_sources.weather && (
                    <p><strong>Weather:</strong> {data.resolved_sources.weather}</p>
                  )}
                  {data.resolved_sources.soil && (
                    <p><strong>Soil:</strong> {data.resolved_sources.soil}</p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap gap-1.5 text-[11px]">
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  N: <strong className="text-slate-900">{data.input_parameters.nitrogen}</strong> kg/ha
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  P: <strong className="text-slate-900">{data.input_parameters.phosphorus}</strong> kg/ha
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  K: <strong className="text-slate-900">{data.input_parameters.potassium}</strong> kg/ha
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  pH: <strong className="text-slate-900">{data.input_parameters.ph}</strong>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  Temp: <strong className="text-slate-900">{data.input_parameters.temperature}°C</strong>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  Humidity: <strong className="text-slate-900">{data.input_parameters.humidity}%</strong>
                </span>
                <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                  Rain: <strong className="text-slate-900">{data.input_parameters.rainfall} mm</strong>
                </span>
              </div>
            </div>
          </div>

          {/* Model Score Dial / Progress Block */}
          <div className="flex flex-col items-center justify-center p-5 rounded-2xl bg-slate-50 border border-slate-200/80 min-w-[200px] text-center self-stretch md:self-auto">
            <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500">
              Ensemble Model Score
            </span>
            <div className="my-2">
              <span className="text-4xl font-black text-forest-800 tracking-tight">
                {topCrop.model_score_percentage}%
              </span>
            </div>
            <div className="w-full bg-slate-200 rounded-full h-2 overflow-hidden mb-2">
              <div
                className="bg-forest-700 h-2 rounded-full transition-all duration-500"
                style={{ width: `${topCrop.model_score_percentage}%` }}
              />
            </div>
            <span className="text-[10px] text-slate-500 leading-tight">
              {topCrop.model_score_percentage >= 50
                ? 'High tree consensus across model estimators'
                : 'Partial consensus across estimators'}
            </span>

            <button
              onClick={onReset}
              className="mt-4 w-full py-1.5 px-3 text-[11px] font-bold text-slate-700 hover:text-forest-900 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors flex items-center justify-center gap-1.5 shadow-2xs"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Test New Parameters
            </button>
          </div>
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SECTION B: RANKED ALTERNATIVE RECOMMENDATIONS */}
      {/* ------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Ranked Crop Alternatives & Viability</h3>
            <p className="text-xs text-slate-500">
              Comparison across alternative candidates evaluated by the ensemble model.
            </p>
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-xs text-slate-600 font-medium">Display Candidates:</span>
            <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              <button
                type="button"
                onClick={() => setViewCount(3)}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                  viewCount === 3
                    ? 'bg-white text-forest-800 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Top 3
              </button>
              <button
                type="button"
                onClick={() => setViewCount(5)}
                className={`px-2.5 py-1 text-xs font-bold rounded-md transition-all ${
                  viewCount === 5
                    ? 'bg-white text-forest-800 shadow-2xs'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Top 5
              </button>
            </div>
          </div>
        </div>

        {/* Alternatives List */}
        <div className="space-y-3">
          {recommendationsToDisplay.map((item: CropSuitabilityItem) => {
            const colors = getSuitabilityColor(item.suitability);
            const isZeroScore = item.model_score < 0.01;

            return (
              <div
                key={item.crop_id}
                className={`p-4 rounded-xl border transition-all ${
                  item.rank === 1
                    ? 'border-forest-600/30 bg-forest-50/20'
                    : isZeroScore
                    ? 'border-slate-200 bg-slate-50/40 opacity-80'
                    : 'border-slate-200/90 bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
                  <div className="flex items-center gap-2.5 flex-wrap">
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                        item.rank === 1
                          ? 'bg-forest-800 text-white'
                          : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      #{item.rank}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">{item.crop_name}</h4>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${colors.bg}`}
                    >
                      {item.suitability}
                    </span>

                    {item.is_tied && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                        {isZeroScore ? 'Tied (0.00%)' : 'Tied Score'}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-extrabold text-slate-800">
                      {item.model_score_percentage}%
                    </span>
                    <span className="text-[10px] text-slate-400">model score</span>
                  </div>
                </div>

                {/* Score bar */}
                <div className="w-full bg-slate-100 rounded-full h-1.5 overflow-hidden mb-2">
                  <div
                    className={`h-1.5 rounded-full transition-all duration-300 ${colors.bar}`}
                    style={{ width: `${Math.max(item.model_score_percentage, 1)}%` }}
                  />
                </div>

                {/* Agronomic reason */}
                <p className="text-xs text-slate-600 leading-relaxed">{item.agronomic_reason}</p>
              </div>
            );
          })}
        </div>
      </div>

      {/* ------------------------------------------------------------- */}
      {/* SECTION C: TRANSPARENCY & SCIENTIFIC CITATIONS */}
      {/* ------------------------------------------------------------- */}
      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 space-y-2">
        <div className="flex items-center gap-2 font-bold text-slate-800">
          <Info className="w-4 h-4 text-forest-700" />
          <span>Model Score Interpretation & Transparency Policy</span>
        </div>
        <p className="text-[11px] leading-relaxed text-slate-500">
          • <strong>Scoring Basis:</strong> The model scores displayed reflect the percentage of decision trees in our Random Forest ensemble that voted for each crop based on ICAR agro-climatic envelopes. They represent relative feature pattern alignment, <strong>not a harvest yield guarantee</strong>.
        </p>
        <p className="text-[11px] leading-relaxed text-slate-500">
          • <strong>Zero-Score Crops:</strong> Candidates labeled as <em>"Not Recommended"</em> received 0.00% voting support because input soil or climate conditions (e.g. excessive or insufficient precipitation) diverge substantially from their cultivation requirements. Order among tied zero-score crops is alphabetical.
        </p>
      </div>
    </div>
  );
};
