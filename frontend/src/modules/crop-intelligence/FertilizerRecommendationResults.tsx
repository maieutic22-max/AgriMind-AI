import React from 'react';
import {
  RotateCcw,
  CheckCircle2,
  AlertTriangle,
  Info,
  Sparkles,
  FlaskConical,
  BookOpen,
  ShieldCheck,
  Clock,
  Package
} from 'lucide-react';
import {
  FertilizerRecommendationResponse,
  NutrientDispositionStatus,
  NutrientRequirementItem,
  ProductAllocationItem,
  ScheduleSplitStage
} from '../../types/fertilizer';

interface FertilizerRecommendationResultsProps {
  data: FertilizerRecommendationResponse;
  onReset: () => void;
}

export const FertilizerRecommendationResults: React.FC<FertilizerRecommendationResultsProps> = ({
  data,
  onReset,
}) => {
  const { stcr_nutrient_demand, product_optimization, application_schedule } = data;

  // Render status badge for nutrient requirements
  const renderDispositionBadge = (status: NutrientDispositionStatus) => {
    switch (status) {
      case 'APPLICATION_REQUIRED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-50 text-emerald-800 border border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" />
            Application Required
          </span>
        );
      case 'CALCULATED_ZERO_DOSE':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-amber-50 text-amber-800 border border-amber-200">
            <Info className="w-3 h-3 text-amber-600" />
            Calculated Zero-Dose
          </span>
        );
      case 'UNCALIBRATED_EXTRAPOLATION':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-rose-50 text-rose-800 border border-rose-200">
            <AlertTriangle className="w-3 h-3 text-rose-600" />
            Uncalibrated Extrapolation
          </span>
        );
      default:
        return null;
    }
  };

  const renderNutrientCard = (
    title: string,
    symbol: string,
    item: NutrientRequirementItem,
    colorClass: string,
    borderClass: string,
    bgClass: string
  ) => {
    const isZeroDose = item.recommended_dose_kgha === 0;

    return (
      <div className={`p-5 rounded-2xl border ${borderClass} ${bgClass} flex flex-col justify-between space-y-4 shadow-2xs`}>
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className={`w-7 h-7 rounded-lg flex items-center justify-center font-black text-xs ${colorClass} bg-white shadow-2xs`}>
                {symbol}
              </span>
              <div>
                <h4 className="font-extrabold text-xs text-slate-900">{title}</h4>
                <p className="text-[10px] text-slate-500 font-mono">
                  Method: {item.soil_test_method}
                </p>
              </div>
            </div>
            {renderDispositionBadge(item.status)}
          </div>

          {/* Doses */}
          <div className="pt-2 flex items-baseline justify-between border-t border-slate-200/60">
            <div>
              <span className="text-[10px] uppercase font-bold text-slate-500 block">
                Recommended Dose
              </span>
              <div className="flex items-baseline gap-1 mt-0.5">
                <span className={`text-2xl font-black ${isZeroDose ? 'text-amber-700' : 'text-slate-900'}`}>
                  {item.recommended_dose_kgha.toFixed(1)}
                </span>
                <span className="text-xs font-bold text-slate-500">kg/ha</span>
              </div>
            </div>

            <div className="text-right">
              <span className="text-[10px] uppercase font-bold text-slate-400 block">
                Raw Equation Output
              </span>
              <span className="text-xs font-mono font-bold text-slate-600">
                {item.raw_calculated_dose_kgha.toFixed(2)} kg/ha
              </span>
            </div>
          </div>

          {/* Status Message */}
          <p className="text-[11px] text-slate-600 leading-relaxed bg-white/70 p-2.5 rounded-xl border border-slate-200/60">
            {item.status_message}
          </p>
        </div>

        {/* Soil Test Reference Metadata */}
        <div className="pt-2 border-t border-slate-200/60 grid grid-cols-2 gap-2 text-[10px]">
          <div>
            <span className="text-slate-400 block font-semibold">Laboratory STV</span>
            <span className="font-bold text-slate-700 font-mono">
              {item.soil_test_value_kgha.toFixed(1)} kg/ha
            </span>
          </div>
          <div className="text-right">
            <span className="text-slate-400 block font-semibold">Calibration Range</span>
            <span className="font-bold text-slate-700 font-mono">
              [{item.calibration_envelope_kgha[0]} – {item.calibration_envelope_kgha[1]}]
            </span>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Crop & Target Yield Summary */}
      <div className="bg-gradient-to-r from-emerald-900 via-teal-900 to-slate-900 rounded-2xl p-6 text-white shadow-xs">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                <FlaskConical className="w-5 h-5" />
              </span>
              <h2 className="text-lg font-black tracking-tight">
                {data.crop} — Targeted Yield Fertilizer Recommendation
              </h2>
            </div>
            <p className="text-xs text-slate-300">
              Calibrated STCR Equation: <span className="font-mono text-emerald-300">{data.equation_id}</span> •{' '}
              {data.state} ({data.zone}) • Soil: {data.soil_order}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <div className="bg-white/10 backdrop-blur-sm border border-white/20 rounded-xl px-4 py-2 text-right">
              <div className="text-[10px] uppercase font-bold text-emerald-200">Targeted Yield</div>
              <div className="text-xl font-black text-white">
                {data.target_yield_t_ha.toFixed(1)} <span className="text-xs font-normal">t/ha</span>{' '}
                <span className="text-xs text-emerald-300">({data.target_yield_q_ha.toFixed(1)} q/ha)</span>
              </div>
            </div>

            <button
              type="button"
              onClick={onReset}
              className="p-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer border border-white/20 flex items-center gap-1.5 text-xs font-bold"
              title="Calculate Another Recommendation"
            >
              <RotateCcw className="w-4 h-4" />
              <span className="hidden sm:inline">New Calculation</span>
            </button>
          </div>
        </div>

        {/* Supplemental stats strip */}
        <div className="mt-4 pt-4 border-t border-white/10 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-slate-400 text-[10px] block font-semibold">FYM Applied</span>
            <span className="font-bold text-emerald-300">
              {data.fym_applied_t_ha > 0 ? `${data.fym_applied_t_ha.toFixed(1)} t/ha` : '0 t/ha (None)'}
            </span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] block font-semibold">Total Product Bulk</span>
            <span className="font-bold text-white">
              {product_optimization.total_product_quantity_kg_ha.toFixed(1)} kg/ha (
              {(product_optimization.total_product_quantity_kg_ha / 50).toFixed(1)} bags)
            </span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] block font-semibold">Product Strategy</span>
            <span className="font-bold text-white font-mono text-[11px]">
              {product_optimization.strategy}
            </span>
          </div>
          <div>
            <span className="text-slate-400 text-[10px] block font-semibold">Application Splits</span>
            <span className="font-bold text-emerald-300">
              {application_schedule?.stages ? `${application_schedule.stages.length} Split Stages` : 'N/A'}
            </span>
          </div>
        </div>
      </div>

      {/* SECTION A: STCR ELEMENTAL REQUIREMENTS */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Section A — STCR Elemental Nutrient Demand (kg/ha)
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-slate-500">
            ICAR / UAS Bengaluru Targeted Yield Model
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {renderNutrientCard(
            'Nitrogen (N)',
            'N',
            stcr_nutrient_demand.nitrogen,
            'text-emerald-700',
            'border-emerald-200',
            'bg-emerald-50/30'
          )}
          {renderNutrientCard(
            'Phosphorus (P₂O₅)',
            'P',
            stcr_nutrient_demand.phosphorus,
            'text-amber-700',
            'border-amber-200',
            'bg-amber-50/30'
          )}
          {renderNutrientCard(
            'Potassium (K₂O)',
            'K',
            stcr_nutrient_demand.potassium,
            'text-blue-700',
            'border-blue-200',
            'bg-blue-50/30'
          )}
        </div>
      </section>

      {/* SECTION B: COMMERCIAL FERTILIZER PRODUCTS */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-teal-600" />
            <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
              Section B — Commercial Fertilizer Products (FCO 1985 Statutory Grades)
            </h3>
          </div>
          <span className="text-[11px] font-semibold text-teal-800 bg-teal-50 px-2 py-0.5 rounded border border-teal-200">
            Strategy: {product_optimization.strategy}
          </span>
        </div>

        {/* Product Allocation Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {product_optimization.products.map((prod: ProductAllocationItem) => {
            const bags50kg = (prod.quantity_kg_ha / 50).toFixed(1);
            return (
              <div
                key={prod.product_id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-extrabold text-slate-900">{prod.product_name}</span>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700 border border-slate-200">
                      {prod.grade}
                    </span>
                  </div>

                  <div className="pt-2 flex items-baseline justify-between border-t border-slate-100">
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Bulk Quantity
                      </span>
                      <div className="flex items-baseline gap-1">
                        <span className="text-2xl font-black text-slate-900">
                          {prod.quantity_kg_ha.toFixed(1)}
                        </span>
                        <span className="text-xs font-bold text-slate-500">kg/ha</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-[10px] uppercase font-bold text-slate-400 block">
                        Farmer Bags (50kg)
                      </span>
                      <span className="text-sm font-extrabold text-emerald-700">
                        ~{bags50kg} bags
                      </span>
                    </div>
                  </div>
                </div>

                {/* Nutrient Contributions */}
                <div className="pt-3 border-t border-slate-100 space-y-1.5 text-[11px]">
                  <div className="text-[10px] uppercase font-bold text-slate-500 mb-1">
                    Nutrients Supplied:
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Nitrogen (N):</span>
                    <span className="font-mono font-bold text-slate-900">
                      {prod.n_supplied_kg_ha.toFixed(1)} kg/ha
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Phosphate (P₂O₅):</span>
                    <span className="font-mono font-bold text-slate-900">
                      {prod.p2o5_supplied_kg_ha.toFixed(1)} kg/ha
                    </span>
                  </div>
                  <div className="flex justify-between items-center text-slate-600">
                    <span>Potash (K₂O):</span>
                    <span className="font-mono font-bold text-slate-900">
                      {prod.k2o_supplied_kg_ha.toFixed(1)} kg/ha
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Nutrient Mass Balance Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
          <div className="p-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Package className="w-4 h-4 text-slate-600" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                Nutrient Mass Balance Verification
              </h4>
            </div>
            <span className="text-[11px] font-semibold text-slate-500">
              Audit: Demand vs Delivery
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-100/70 text-slate-600 uppercase text-[10px] font-bold">
                <tr>
                  <th className="py-2.5 px-4">Nutrient</th>
                  <th className="py-2.5 px-4">STCR Target Demand</th>
                  <th className="py-2.5 px-4">Supplied by Products</th>
                  <th className="py-2.5 px-4">Net Balance (Surplus/Deficit)</th>
                  <th className="py-2.5 px-4 text-right">Balance Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-medium">
                {/* Nitrogen */}
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Nitrogen (N)</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.n_balance.target_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.n_balance.supplied_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono font-bold">
                    {product_optimization.n_balance.balance_kg_ha >= 0 ? '+' : ''}
                    {product_optimization.n_balance.balance_kg_ha.toFixed(1)} kg/ha
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {product_optimization.n_balance.status}
                    </span>
                  </td>
                </tr>

                {/* Phosphorus */}
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Phosphorus (P₂O₅)</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.p2o5_balance.target_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.p2o5_balance.supplied_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono font-bold">
                    {product_optimization.p2o5_balance.balance_kg_ha >= 0 ? '+' : ''}
                    {product_optimization.p2o5_balance.balance_kg_ha.toFixed(1)} kg/ha
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {product_optimization.p2o5_balance.status}
                    </span>
                  </td>
                </tr>

                {/* Potassium */}
                <tr>
                  <td className="py-3 px-4 font-bold text-slate-900">Potassium (K₂O)</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.k2o_balance.target_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono">{product_optimization.k2o_balance.supplied_kg_ha.toFixed(1)} kg/ha</td>
                  <td className="py-3 px-4 font-mono font-bold">
                    {product_optimization.k2o_balance.balance_kg_ha >= 0 ? '+' : ''}
                    {product_optimization.k2o_balance.balance_kg_ha.toFixed(1)} kg/ha
                  </td>
                  <td className="py-3 px-4 text-right">
                    <span className="inline-block px-2 py-0.5 rounded text-[10px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
                      {product_optimization.k2o_balance.status}
                    </span>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>

        {/* Optimizer Advisories */}
        {product_optimization.advisories && product_optimization.advisories.length > 0 && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
            <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-500" />
              Agronomic Product Advisories:
            </div>
            <ul className="list-disc list-inside text-xs text-slate-600 space-y-1">
              {product_optimization.advisories.map((adv: string, idx: number) => (
                <li key={idx} className="leading-relaxed">{adv}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* SECTION C: PHYSIOLOGICAL APPLICATION SCHEDULE */}
      {application_schedule && application_schedule.is_schedule_available && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-blue-600" />
              <h3 className="text-xs font-black uppercase tracking-wider text-slate-800">
                Section C — Physiological Application Schedule (UAS Bengaluru Package of Practices)
              </h3>
            </div>
            <span className="text-[11px] font-semibold text-blue-800 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              Source: {application_schedule.recommendation_source}
            </span>
          </div>

          {/* Timeline Stages */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {application_schedule.stages.map((stage: ScheduleSplitStage, idx: number) => (
              <div
                key={idx}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 text-blue-800 border border-blue-200">
                      Stage {idx + 1}
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-600 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-blue-600" />
                      {stage.timing_das === 0 ? '0 DAS (At Sowing)' : `${stage.timing_das} DAS`}
                    </span>
                  </div>

                  <div>
                    <h4 className="font-extrabold text-sm text-slate-900">{stage.stage_name}</h4>
                    <p className="text-[11px] text-slate-500 mt-0.5">{stage.timing}</p>
                  </div>

                  {/* Stage Product Quantities */}
                  <div className="pt-3 border-t border-slate-100 space-y-2">
                    <div className="text-[10px] uppercase font-bold text-slate-400">
                      Products to Apply:
                    </div>
                    {stage.products.map((p: ProductAllocationItem) => (
                      <div
                        key={p.product_id}
                        className="flex items-center justify-between text-xs p-2 rounded-lg bg-slate-50 border border-slate-100"
                      >
                        <span className="font-bold text-slate-800">{p.product_name}</span>
                        <div className="text-right">
                          <span className="font-mono font-black text-emerald-700">
                            {p.quantity_kg_ha.toFixed(1)} kg/ha
                          </span>
                          <span className="text-[10px] text-slate-400 block">
                            (~{(p.quantity_kg_ha / 50).toFixed(1)} bags)
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Stage Nutrient Delivery Footer */}
                <div className="pt-3 border-t border-slate-100 text-[10px] text-slate-500 flex justify-between font-mono">
                  <span>N: {stage.n_supplied_kg_ha.toFixed(1)} kg</span>
                  <span>P₂O₅: {stage.p2o5_supplied_kg_ha.toFixed(1)} kg</span>
                  <span>K₂O: {stage.k2o_supplied_kg_ha.toFixed(1)} kg</span>
                </div>
              </div>
            ))}
          </div>

          {/* Schedule Advisories */}
          {application_schedule.schedule_advisories && application_schedule.schedule_advisories.length > 0 && (
            <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-200 space-y-1.5">
              <div className="text-[11px] font-bold text-blue-900 uppercase tracking-wider flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 text-blue-700" />
                Agronomic Split Guidance & Moisture Precautions:
              </div>
              <ul className="list-disc list-inside text-xs text-slate-700 space-y-1">
                {application_schedule.schedule_advisories.map((adv: string, idx: number) => (
                  <li key={idx} className="leading-relaxed">{adv}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* SECTION D: AGRONOMIC GUIDANCE & SCIENTIFIC CITATIONS */}
      <section className="bg-slate-50 rounded-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-4 h-4 text-emerald-700" />
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
            Section D — Agronomic Rules, Zero-Dose Semantics & Research Citations
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600 leading-relaxed">
          {/* Zero-Dose Scientific Semantics */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />
              Agronomic Meaning of Calculated Zero-Dose
            </h4>
            <p>
              When an STCR equation outputs a zero or negative fertilizer dose within the validated calibration range,
              it represents a mathematical finding that available soil nutrient reserves and/or mineralized organic
              manure are projected to meet crop nutrient uptake for the targeted yield.
            </p>
            <p className="text-[11px] text-slate-500">
              It does not imply that fertilizer can be permanently omitted in subsequent crop rotations without
              depleting soil nutrient reserves.
            </p>
          </div>

          {/* Placement & Efficiency Rules */}
          <div className="p-4 rounded-xl bg-white border border-slate-200 space-y-2">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-teal-600" />
              Nutrient Placement & Fertilizer Use Efficiency (FUE)
            </h4>
            <p>
              Phosphatic fertilizers (DAP, SSP, NPK complexes) must be applied as a basal dose and band-placed 5 cm
              below and 5 cm to the side of the seed line to maximize early root interception and prevent chemical
              fixation in Alfisols.
            </p>
            <p className="text-[11px] text-slate-500">
              Top-dressed urea must be applied only under optimum soil moisture conditions; avoid top-dressing onto dry
              soil surfaces to prevent ammoniacal volatilization losses.
            </p>
          </div>
        </div>

        {/* Formal Citation Box */}
        <div className="p-3.5 rounded-xl bg-white border border-slate-200 flex items-start gap-3">
          <span className="p-1 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 mt-0.5">
            <BookOpen className="w-3.5 h-3.5" />
          </span>
          <div className="text-[11px] text-slate-600 space-y-0.5">
            <span className="font-bold text-slate-800 block">Primary Agronomic Reference Citation:</span>
            <p className="font-mono text-[10px] text-slate-500 leading-normal">{data.citation}</p>
          </div>
        </div>
      </section>
    </div>
  );
};
