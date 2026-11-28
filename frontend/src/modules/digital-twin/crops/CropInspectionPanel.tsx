/**
 * AgriMind AI — Crop Biological Inspection Panel
 * Detailed morphological and phenological inspection panel showing
 * visible biological structures, GDD accumulation, root & canopy depth,
 * and smart irrigation status for the selected plot.
 */

import React from 'react';
import {
  Activity,
  Droplets,
  Calendar,
  Thermometer,
  Eye,
  ExternalLink,
  X,
  Layers,
  AlertTriangle,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CropGrowthPrediction, FieldIrrigationRecommendation, Plot } from '../../../types';
import { BIOLOGICAL_STAGE_NAMES, CropGrowthEngine } from './CropGrowthEngine';

interface CropInspectionPanelProps {
  plot: Plot | null;
  cropPrediction?: CropGrowthPrediction | null;
  irrigationRecommendation?: FieldIrrigationRecommendation | null;
  showUndergroundPods: boolean;
  onToggleUndergroundPods: () => void;
  onFocusCloseup: () => void;
  onClose: () => void;
}

export const CropInspectionPanel: React.FC<CropInspectionPanelProps> = ({
  plot,
  cropPrediction,
  irrigationRecommendation,
  showUndergroundPods,
  onToggleUndergroundPods,
  onFocusCloseup,
  onClose,
}) => {
  if (!plot) return null;

  const hasRealSowingDate = Boolean(
    plot.planting_date && (cropPrediction ? cropPrediction.has_real_planting_date !== false : true)
  );
  const stageIndex = CropGrowthEngine.getBiologicalStageIndex(plot, cropPrediction);
  const stageName = BIOLOGICAL_STAGE_NAMES[stageIndex] || 'Vegetative Growth';
  const cropType = plot.crop_type || 'Maize';
  const isGroundnut = /groundnut|peanut/i.test(cropType);

  // Compute morphological features based on crop & stage
  const getMorphologyDetails = () => {
    switch (cropType) {
      case 'Maize':
        return {
          stem: stageIndex >= 3 ? 'Stout segmented culm with prominent intercalary nodes' : 'Tender young shoot',
          foliage: `${Math.min(14, Math.max(2, stageIndex * 2))} broad arching linear leaves with prominent midrib`,
          reproductive:
            stageIndex >= 6
              ? 'Dense golden grain ear (R6 physiological maturity) with dry silks'
              : stageIndex >= 5
              ? 'Kernel blister & dough filling stage; ear husks swollen'
              : stageIndex >= 4
              ? 'Terminal staminate tassel shedding pollen; receptive lateral ear silks'
              : 'Vegetative whorl formation',
          roots: stageIndex >= 3 ? 'Nodal prop/brace roots anchoring into soil' : 'Fibrous seminal root system',
        };
      case 'Rice':
        return {
          stem: 'Tillering culms with hollow internodes and active tillers',
          foliage: 'Slender linear leaves with pronounced ligule and auricles',
          reproductive:
            stageIndex >= 6
              ? 'Golden arching terminal panicles with hardened grains'
              : stageIndex >= 4
              ? 'Anthesis; panicle emergence from flag leaf sheath'
              : 'Booting; panicle primordium differentiation',
          roots: 'Dense fibrous adventitious root system adapted to wet soil',
        };
      case 'Wheat':
        return {
          stem: 'Erect cylindrical hollow culm with smooth nodes',
          foliage: 'Linear parallel-veined leaves with distinct auricles',
          reproductive:
            stageIndex >= 6
              ? 'Amber golden spike with mature caryopsis grains'
              : stageIndex >= 4
              ? 'Spike emergence with prominent stiff awn bristles'
              : 'Jointing and stem extension phase',
          roots: 'Deep crown and seminal root penetration',
        };
      case 'Cotton':
        return {
          stem: 'Woody taproot stem with lateral fruiting branches',
          foliage: 'Distinct 3-5 pointed lobed leaves with reticulate venation',
          reproductive:
            stageIndex >= 6
              ? 'Dehiscent open bolls displaying visible fluffy white cotton locules'
              : stageIndex >= 5
              ? 'Green 4-locular capsules (bolls) enlarging'
              : stageIndex >= 4
              ? 'Creamy white blossoms turning pink post-pollination; pyramidal squares'
              : 'Vegetative branching',
          roots: 'Deep taproot reaching subsoil moisture reserves',
        };
      case 'Tomato':
        return {
          stem: 'Pubescent glandular vine with sticky glandular hairs',
          foliage: 'Pinnately compound serrated leaflets with characteristic aroma',
          reproductive:
            stageIndex >= 6
              ? 'Trusses of deep crimson red mature pomodoro fruits'
              : stageIndex >= 5
              ? 'Firm green expanding berry clusters'
              : stageIndex >= 4
              ? '5-pointed yellow star flowers in cyme clusters'
              : 'Lateral sympodial vine growth',
          roots: 'Extensive fibrous root mat concentrated in top 30cm',
        };
      case 'Groundnut':
        return {
          stem: 'Trailing branched runner stem close to soil surface',
          foliage: 'Tetrafoliate pinnate leaves (4 leaflets per leaf)',
          reproductive:
            stageIndex >= 5
              ? 'Geotropic pegs penetrated beneath soil with subterranean pods!'
              : stageIndex >= 4
              ? 'Bright yellow papilionaceous peaflowers at stem nodes'
              : 'Vegetative spreading canopy',
          roots: 'Nodulated taproot with nitrogen-fixing rhizobia bacteria',
        };
      case 'Soybean':
        return {
          stem: 'Erect branched stem with fine brown pubescence',
          foliage: 'Characteristic trifoliate ovate leaves',
          reproductive:
            stageIndex >= 6
              ? 'Hairy brown pods containing mature spherical seeds; leaf yellowing'
              : stageIndex >= 5
              ? 'Flat green pods enlarging along nodes'
              : stageIndex >= 4
              ? 'Small purple or white blossoms along stem leaf axils'
              : 'Vegetative node development',
          roots: 'Taproot with dense atmospheric nitrogen-fixing nodules',
        };
      case 'Sugarcane':
      default:
        return {
          stem: 'Thick, hard fibrous jointed stalks with prominent internodal wax rings',
          foliage: 'Dense arching canopy of long linear leaves with serrated margins',
          reproductive: 'Vegetative sucrose accumulation (commercial non-flowering cycle)',
          roots: 'Extensive fibrous root stool anchoring into clay loam',
        };
    }
  };

  const morphology = getMorphologyDetails();

  return (
    <div className="absolute bottom-6 left-6 max-w-md w-full bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-5 text-white z-20 space-y-4">
      {/* Header */}
      <div className="flex items-start justify-between border-b border-white/10 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse" />
            <h3 className="font-bold text-sm tracking-tight text-white">{plot.name}</h3>
          </div>
          <p className="text-xs text-emerald-400 font-medium mt-0.5">
            {cropType} · {plot.crop_variety || 'Unspecified Cultivar'}
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Focus Camera Close-Up"
            onClick={onFocusCloseup}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-300 transition-colors"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Close Panel"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-slate-400 hover:text-white transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Growth Stage Progress */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-400 flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-emerald-400" /> Phenological Stage
          </span>
          <span className={`font-bold ${hasRealSowingDate ? 'text-amber-400' : 'text-amber-300/80 text-[11px]'}`}>
            {hasRealSowingDate ? stageName : 'Growth Estimate Unavailable'}
          </span>
        </div>
        <div className="w-full bg-slate-800 h-2 rounded-full overflow-hidden border border-white/5">
          <div
            className={`h-full rounded-full transition-all duration-500 ${
              hasRealSowingDate
                ? 'bg-gradient-to-r from-emerald-500 to-amber-500'
                : 'bg-slate-700/50'
            }`}
            style={{ width: hasRealSowingDate ? `${Math.min(100, Math.max(12, ((stageIndex + 1) / 8) * 100))}%` : '0%' }}
          />
        </div>
      </div>

      {/* Missing Sowing Date Informative Callout */}
      {!hasRealSowingDate && (
        <div className="bg-amber-500/10 border border-amber-500/25 rounded-xl p-2.5 text-[11px] text-amber-200/90 flex items-start gap-2">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
          <span>
            Sowing date not recorded — enter planting date in Plot Settings to calculate thermal GDD accumulation and unlock real-time phenological tracking.
          </span>
        </div>
      )}

      {/* Morphological Biological Structures Breakdown */}
      <div className="bg-slate-800/60 rounded-xl p-3 border border-white/5 space-y-2 text-xs">
        <div className="font-bold text-slate-300 flex items-center gap-1.5 text-[11px] uppercase tracking-wider">
          <Layers className="w-3.5 h-3.5 text-emerald-400" /> Visible Biological Structures
        </div>

        <div className="grid grid-cols-1 gap-1.5 text-[11px] text-slate-300">
          <div>
            <span className="text-slate-400 font-semibold">Stalk / Stem:</span> {morphology.stem}
          </div>
          <div>
            <span className="text-slate-400 font-semibold">Canopy & Leaves:</span> {morphology.foliage}
          </div>
          <div>
            <span className="text-slate-400 font-semibold">Reproductive Organs:</span> {morphology.reproductive}
          </div>
          <div>
            <span className="text-slate-400 font-semibold">Root Architecture:</span> {morphology.roots}
          </div>
        </div>

        {/* Special Groundnut Underground Toggle */}
        {isGroundnut && (
          <div className="pt-2 border-t border-white/10 flex items-center justify-between">
            <span className="text-[11px] text-amber-300 font-medium">Underground Pegs & Pods</span>
            <button
              type="button"
              onClick={onToggleUndergroundPods}
              className={`px-2 py-1 rounded text-[10px] font-bold border transition-colors ${
                showUndergroundPods
                  ? 'bg-amber-600 border-amber-400 text-white'
                  : 'bg-white/10 border-white/20 text-slate-300'
              }`}
            >
              {showUndergroundPods ? 'Hide Subsoil' : 'Inspect Subsoil'}
            </button>
          </div>
        )}
      </div>

      {/* Agronomic Telemetry Grid */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="bg-slate-800/40 p-2.5 rounded-xl border border-white/5 space-y-0.5">
          <span className="text-slate-400 text-[10px] block flex items-center gap-1">
            <Calendar className="w-3 h-3 text-slate-400" /> Sowing Date
          </span>
          <span className="font-bold text-white text-xs">
            {plot.planting_date ? plot.planting_date.split('T')[0] : 'Not recorded'}
          </span>
        </div>

        <div className="bg-slate-800/40 p-2.5 rounded-xl border border-white/5 space-y-0.5">
          <span className="text-slate-400 text-[10px] block flex items-center gap-1">
            <Thermometer className="w-3 h-3 text-amber-400" /> Thermal GDD
          </span>
          <span className={`font-bold text-xs ${hasRealSowingDate ? 'text-amber-300' : 'text-amber-300/80 text-[11px]'}`}>
            {hasRealSowingDate && cropPrediction
              ? `${Math.round(cropPrediction.thermal_parameters?.accumulated_gdd || 0)} °C-days`
              : 'Growth Estimate Unavailable'}
          </span>
        </div>
      </div>

      {/* Smart Irrigation Action Link */}
      <div className="pt-1 flex items-center justify-between">
        <Link
          to={`/smart-irrigation?farmId=${plot.farm_id}&plotId=${plot.id}`}
          className="text-xs text-sky-400 hover:text-sky-300 font-semibold inline-flex items-center gap-1 transition-colors"
        >
          <Droplets className="w-3.5 h-3.5" /> View Detailed Irrigation Plan
          <ExternalLink className="w-3 h-3 ml-0.5" />
        </Link>

        {irrigationRecommendation && (
          <span
            className={`text-[10px] px-2 py-0.5 rounded-full font-bold border ${
              irrigationRecommendation.urgency === 'CRITICAL' || irrigationRecommendation.urgency === 'MODERATE'
                ? 'bg-rose-500/20 text-rose-300 border-rose-500/40'
                : 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
            }`}
          >
            {irrigationRecommendation.urgency === 'CRITICAL' || irrigationRecommendation.urgency === 'MODERATE'
              ? 'Water Deficit'
              : 'Sufficient Water'}
          </span>
        )}
      </div>
    </div>
  );
};
