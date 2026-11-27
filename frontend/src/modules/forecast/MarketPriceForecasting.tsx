import React, { useState, useEffect, useMemo } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Sparkles,
  Calendar,
  CheckCircle2,
  RefreshCw,
  SlidersHorizontal,
  Bookmark,
  BookmarkCheck,
  FileText,
  Printer,
  Info,
  Clock,
  Building2,
  Award,
  Zap,
} from 'lucide-react';
import {
  ForecastMetadataResponse,
  HistoricalAnalysisResponse,
  PriceForecastResponse,
  ForecastHistoryItem,
  ModelBenchmarkComparisonResponse,
  MandiOption,
} from '../../types/forecast';
import { forecastApi, DEFAULT_FORECAST_METADATA } from '../../services/forecastApi';

export const MarketPriceForecasting: React.FC = () => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'forecast' | 'historical' | 'evaluation' | 'history'>('forecast');

  // Metadata & Selection state
  const [metadata, setMetadata] = useState<ForecastMetadataResponse>(DEFAULT_FORECAST_METADATA);
  const [selectedCrop, setSelectedCrop] = useState<string>('Onion');
  const [selectedMandi, setSelectedMandi] = useState<string>('Lasalgaon APMC');
  const [selectedHorizon, setSelectedHorizon] = useState<number>(15);
  const [selectedModel, setSelectedModel] = useState<string>('holt_damped');

  // Data State
  const [currentForecast, setCurrentForecast] = useState<PriceForecastResponse | null>(null);
  const [historicalData, setHistoricalData] = useState<HistoricalAnalysisResponse | null>(null);
  const [modelBenchmarks, setModelBenchmarks] = useState<ModelBenchmarkComparisonResponse | null>(null);
  const [historyList, setHistoryList] = useState<ForecastHistoryItem[]>([]);

  // Loading & Action State
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [showExportModal, setShowExportModal] = useState<boolean>(false);
  const [hoveredPoint, setHoveredPoint] = useState<{
    type: 'hist' | 'pred';
    date: string;
    price: number;
    lower95?: number;
    upper95?: number;
    dayOffset?: number;
  } | null>(null);

  // Available mandis for the selected crop
  const availableMandis: MandiOption[] = useMemo(() => {
    return metadata.mandis_by_commodity[selectedCrop] || [
      { market: 'Lasalgaon APMC', district: 'Nashik', state: 'Maharashtra', is_primary: true },
    ];
  }, [metadata, selectedCrop]);

  // 1. Initial Load: Fetch Metadata & Initial Forecast
  useEffect(() => {
    const init = async () => {
      try {
        const meta = await forecastApi.getMetadata();
        setMetadata(meta);

        // Fetch initial forecast for default (Onion / Lasalgaon)
        const initForecast = await forecastApi.predictPrice({
          commodity: 'Onion',
          market: 'Lasalgaon APMC',
          horizon_days: 15,
          model_type: 'holt_damped',
          state: 'Maharashtra',
          district: 'Nashik',
        });
        setCurrentForecast(initForecast);

        // Fetch historical analysis
        const hist = await forecastApi.getHistoricalAnalysis({
          commodity: 'Onion',
          market: 'Lasalgaon APMC',
          period_days: 30,
        });
        setHistoricalData(hist);

        // Fetch history
        const histItems = await forecastApi.getHistory();
        setHistoryList(histItems);
      } catch (err) {
        console.error('Forecasting init error:', err);
      }
    };
    init();
  }, []);

  // Handle Crop Change: auto-update primary mandi and trigger fresh forecast
  const handleCropChange = async (cropName: string) => {
    setSelectedCrop(cropName);
    const mandis = metadata.mandis_by_commodity[cropName];
    const newMandi = mandis && mandis.length > 0 ? mandis[0].market : 'Nashik APMC Yard';
    setSelectedMandi(newMandi);

    await runForecastingWorkflow(cropName, newMandi, selectedHorizon, selectedModel);
  };

  // Run the full forecasting workflow
  const runForecastingWorkflow = async (
    crop: string,
    mandi: string,
    horizon: number,
    model: string
  ) => {
    setIsGenerating(true);
    try {
      const mandiObj = (metadata.mandis_by_commodity[crop] || []).find((m) => m.market === mandi);
      const state = mandiObj?.state || 'Maharashtra';
      const district = mandiObj?.district || 'Nashik';

      const [forecastRes, histRes, historyRes] = await Promise.all([
        forecastApi.predictPrice({
          commodity: crop,
          market: mandi,
          horizon_days: horizon,
          model_type: model,
          state,
          district,
        }),
        forecastApi.getHistoricalAnalysis({
          commodity: crop,
          market: mandi,
          state,
          district,
          period_days: 30,
        }),
        forecastApi.getHistory({ commodity: crop, market: mandi }),
      ]);

      setCurrentForecast(forecastRes);
      setHistoricalData(histRes);
      setHistoryList(historyRes);

      // If on evaluation tab, also refresh model benchmarks
      if (activeTab === 'evaluation') {
        const benchmarks = await forecastApi.compareModelBenchmarks(crop, mandi);
        setModelBenchmarks(benchmarks);
      }
    } catch (err) {
      console.error('Failed to generate forecast:', err);
    } finally {
      setIsGenerating(false);
    }
  };

  // Fetch benchmark evaluation when switching to evaluation tab
  useEffect(() => {
    if (activeTab === 'evaluation' && !modelBenchmarks) {
      forecastApi.compareModelBenchmarks(selectedCrop, selectedMandi).then((b) => {
        setModelBenchmarks(b);
      });
    }
  }, [activeTab, selectedCrop, selectedMandi, modelBenchmarks]);

  // Toggle bookmark
  const handleToggleSave = async (id: string) => {
    try {
      const res = await forecastApi.toggleSaveForecast(id);
      setHistoryList((prev) =>
        prev.map((item) => (item.id === id ? { ...item, is_saved: res.is_saved } : item))
      );
      if (currentForecast && currentForecast.id === id) {
        // Toggle saved flag
      }
    } catch (err) {
      console.error('Failed to toggle save:', err);
    }
  };

  // --------------------------------------------------------------------------
  // SVG Chart Projection Dimensions & Calculation
  // --------------------------------------------------------------------------
  const chartData = useMemo(() => {
    if (!currentForecast) return null;

    // Combine last 14 historical points + all forecast points
    const histPoints = (currentForecast.historical_series || []).slice(-14);
    const predPoints = currentForecast.forecast_series || [];

    const allPrices = [
      ...histPoints.map((p) => p.modal_price),
      ...predPoints.map((p) => p.predicted_modal),
      ...predPoints.map((p) => p.upper_bound_95),
      ...predPoints.map((p) => p.lower_bound_95),
    ];

    const minPrice = Math.floor(Math.min(...allPrices) * 0.96);
    const maxPrice = Math.ceil(Math.max(...allPrices) * 1.04);
    const priceRange = maxPrice - minPrice || 1;

    const width = 840;
    const height = 300;
    const padding = { top: 25, right: 35, bottom: 45, left: 60 };
    const chartW = width - padding.left - padding.right;
    const chartH = height - padding.top - padding.bottom;

    const totalSteps = histPoints.length + predPoints.length - 1;
    const getX = (index: number) => padding.left + (index / totalSteps) * chartW;
    const getY = (val: number) => padding.top + chartH - ((val - minPrice) / priceRange) * chartH;

    // Build historical SVG polyline
    const histCoords = histPoints.map((p, idx) => ({
      x: getX(idx),
      y: getY(p.modal_price),
      point: p,
      idx,
    }));
    const histPath = histCoords.reduce(
      (acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`,
      ''
    );

    // Build forecast SVG polyline starting at the last historical point
    const splitIndex = histPoints.length - 1;
    const lastHistCoord = histCoords[splitIndex];

    const predCoords = predPoints.map((p, idx) => ({
      x: getX(splitIndex + 1 + idx),
      y: getY(p.predicted_modal),
      yUpper95: getY(p.upper_bound_95),
      yLower95: getY(p.lower_bound_95),
      point: p,
      idx,
    }));

    const predPath = [lastHistCoord, ...predCoords].reduce(
      (acc, c, idx) => `${acc} ${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`,
      ''
    );

    // Build confidence interval polygon band
    const upperPath = [lastHistCoord, ...predCoords].map((c) => `${c.x.toFixed(1)},${('yUpper95' in c ? c.yUpper95 : c.y).toFixed(1)}`);
    const lowerPath = [lastHistCoord, ...predCoords].reverse().map((c) => `${c.x.toFixed(1)},${('yLower95' in c ? c.yLower95 : c.y).toFixed(1)}`);
    const ciPolygon = `${upperPath.join(' ')} ${lowerPath.join(' ')}`;

    // Generate 5 horizontal price grid lines
    const yGridTicks = [0, 0.25, 0.5, 0.75, 1.0].map((ratio) => {
      const val = Math.round(minPrice + ratio * priceRange);
      return { val, y: getY(val) };
    });

    return {
      width,
      height,
      padding,
      minPrice,
      maxPrice,
      histCoords,
      predCoords,
      histPath,
      predPath,
      ciPolygon,
      yGridTicks,
      lastHistCoord,
      splitIndex,
    };
  }, [currentForecast]);

  return (
    <div className="space-y-6">
      {/* -------------------------------------------------------------------- */}
      {/* Header Banner                                                        */}
      {/* -------------------------------------------------------------------- */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-800 border border-emerald-200">
                Member 3 · Deliverable D25
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-700 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Official AGMARKNET Verified Data
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                Statistical Estimate
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight flex items-center gap-2">
              <TrendingUp className="w-6 h-6 text-emerald-600" />
              Market Price Forecasting Model
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-3xl leading-relaxed">
              Econometric and time-series price projections for agricultural commodities. Features walk-forward
              out-of-sample backtest validation, 95% confidence intervals, and optimal selling window advisory.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start lg:self-center">
            <button
              onClick={() => setShowExportModal(true)}
              className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 shadow-sm"
            >
              <FileText className="w-3.5 h-3.5 text-slate-600" />
              Advisory Report
            </button>
            <button
              onClick={() =>
                runForecastingWorkflow(selectedCrop, selectedMandi, selectedHorizon, selectedModel)
              }
              disabled={isGenerating}
              className="px-4 py-2 bg-[#1e3220] hover:bg-[#162518] text-white font-bold rounded-xl text-xs transition-colors flex items-center gap-2 shadow-sm disabled:opacity-70"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isGenerating ? 'animate-spin' : ''}`} />
              {isGenerating ? 'Computing Model...' : 'Re-Forecast'}
            </button>
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Commodity Chips Selection                                          */}
        {/* ------------------------------------------------------------------ */}
        <div className="mt-5 pt-4 border-t border-slate-100">
          <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2 flex items-center justify-between">
            <span>Select Commodity:</span>
            <span className="text-[10px] font-normal text-slate-400">
              Reporting: APMC Mandis (Maharashtra, Karnataka, MP, Punjab, Gujarat)
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {metadata.commodities.map((crop) => {
              const isSelected = selectedCrop === crop.name;
              return (
                <button
                  key={crop.name}
                  onClick={() => handleCropChange(crop.name)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 ${
                    isSelected
                      ? 'bg-emerald-600 text-white shadow-sm ring-2 ring-emerald-600/30'
                      : 'bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-200/80'
                  }`}
                >
                  <span className="text-sm">{crop.icon}</span>
                  <span>{crop.name}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* ------------------------------------------------------------------ */}
        {/* Cascading Filter Controls Bar                                      */}
        {/* ------------------------------------------------------------------ */}
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-slate-50/80 rounded-xl border border-slate-200/60 text-xs">
          {/* Mandi Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-emerald-700" /> APMC Market Yard:
            </label>
            <select
              value={selectedMandi}
              onChange={(e) => {
                const newMandi = e.target.value;
                setSelectedMandi(newMandi);
                runForecastingWorkflow(selectedCrop, newMandi, selectedHorizon, selectedModel);
              }}
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {availableMandis.map((m) => (
                <option key={m.market} value={m.market}>
                  {m.market} ({m.district}, {m.state}) {m.is_primary ? '★ Primary' : ''}
                </option>
              ))}
            </select>
          </div>

          {/* Horizon Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-emerald-700" /> Forecast Horizon:
            </label>
            <div className="grid grid-cols-3 gap-1 bg-white p-0.5 rounded-lg border border-slate-200">
              {metadata.horizons.map((h) => (
                <button
                  key={h.days}
                  onClick={() => {
                    setSelectedHorizon(h.days);
                    runForecastingWorkflow(selectedCrop, selectedMandi, h.days, selectedModel);
                  }}
                  className={`py-1 text-[11px] font-bold rounded-md transition-all ${
                    selectedHorizon === h.days
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {h.days} Days
                </button>
              ))}
            </div>
          </div>

          {/* Model Selector */}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1 flex items-center gap-1">
              <SlidersHorizontal className="w-3.5 h-3.5 text-emerald-700" /> Time-Series Model:
            </label>
            <select
              value={selectedModel}
              onChange={(e) => {
                const newModel = e.target.value;
                setSelectedModel(newModel);
                runForecastingWorkflow(selectedCrop, selectedMandi, selectedHorizon, newModel);
              }}
              className="w-full bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500"
            >
              {metadata.models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.tag})
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* Top Summary KPI Cards                                                */}
      {/* -------------------------------------------------------------------- */}
      {currentForecast && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Current Modal Rate */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Current Mandi Modal</span>
              <span className="p-1 rounded-md bg-emerald-50 text-emerald-700">
                <Building2 className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900">
              ₹{currentForecast.baseline_modal_price.toLocaleString('en-IN')}{' '}
              <span className="text-xs font-semibold text-slate-400">/ quintal</span>
            </div>
            <div className="text-[11px] text-slate-500 flex items-center gap-1.5 pt-1">
              <span className="font-semibold text-emerald-700">{selectedMandi}</span>
              <span>· {currentForecast.variety}</span>
            </div>
          </div>

          {/* Card 2: Predicted Target Price */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Predicted Modal ({selectedHorizon}D Target)</span>
              <span
                className={`p-1 rounded-md ${
                  currentForecast.price_change >= 0
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-rose-50 text-rose-700'
                }`}
              >
                {currentForecast.price_change >= 0 ? (
                  <TrendingUp className="w-4 h-4" />
                ) : (
                  <TrendingDown className="w-4 h-4" />
                )}
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900 flex items-baseline gap-2">
              ₹{currentForecast.predicted_modal_price.toLocaleString('en-IN')}
              <span
                className={`text-xs font-bold px-1.5 py-0.5 rounded-md ${
                  currentForecast.price_change >= 0
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-rose-100 text-rose-800'
                }`}
              >
                {currentForecast.price_change >= 0 ? '+' : ''}
                {currentForecast.price_change_pct.toFixed(1)}%
              </span>
            </div>
            <div className="text-[11px] text-slate-500 pt-1">
              Net Delta:{' '}
              <strong className={currentForecast.price_change >= 0 ? 'text-emerald-700' : 'text-rose-700'}>
                {currentForecast.price_change >= 0 ? '+' : ''}₹{currentForecast.price_change.toFixed(0)}/qtl
              </strong>
            </div>
          </div>

          {/* Card 3: Market Trend Direction */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Expected Trend Signal</span>
              <span className="p-1 rounded-md bg-slate-100 text-slate-600">
                <Sparkles className="w-4 h-4 text-emerald-600" />
              </span>
            </div>
            <div className="flex items-center gap-2">
              <span
                className={`text-sm font-black px-2.5 py-1 rounded-lg ${
                  currentForecast.predicted_trend === 'BULLISH_UPWARD'
                    ? 'bg-emerald-600 text-white'
                    : currentForecast.predicted_trend === 'BEARISH_DOWNWARD'
                    ? 'bg-rose-600 text-white'
                    : 'bg-slate-700 text-white'
                }`}
              >
                {currentForecast.predicted_trend.replace('_', ' ')}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 pt-1 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-amber-500" />
              Confidence Score: <strong>{currentForecast.confidence_score.toFixed(1)}%</strong>
            </div>
          </div>

          {/* Card 4: Model Backtest Accuracy */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-1">
            <div className="flex items-center justify-between text-slate-500 text-xs font-semibold">
              <span>Walk-Forward Backtest</span>
              <span className="p-1 rounded-md bg-blue-50 text-blue-700">
                <Zap className="w-4 h-4" />
              </span>
            </div>
            <div className="text-2xl font-black text-slate-900">
              {currentForecast.evaluation_metrics.mape.toFixed(2)}%{' '}
              <span className="text-xs font-semibold text-slate-400">MAPE</span>
            </div>
            <div className="text-[11px] text-slate-500 pt-1 flex items-center justify-between">
              <span>
                MAE: <strong>₹{currentForecast.evaluation_metrics.mae.toFixed(0)}/qtl</strong>
              </span>
              <span>
                Directional: <strong>{currentForecast.evaluation_metrics.directional_accuracy_pct.toFixed(0)}%</strong>
              </span>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* Navigation Sub-Tabs                                                  */}
      {/* -------------------------------------------------------------------- */}
      <div className="flex items-center gap-2 border-b border-slate-200 pb-2">
        <button
          onClick={() => setActiveTab('forecast')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'forecast'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <TrendingUp className="w-4 h-4" />
          Forecast & Projections
        </button>

        <button
          onClick={() => setActiveTab('historical')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'historical'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Calendar className="w-4 h-4" />
          Historical Market Analysis
        </button>

        <button
          onClick={() => setActiveTab('evaluation')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'evaluation'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Award className="w-4 h-4" />
          Model Performance & Benchmarks
        </button>

        <button
          onClick={() => setActiveTab('history')}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 ${
            activeTab === 'history'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
          }`}
        >
          <Bookmark className="w-4 h-4" />
          Prediction History ({historyList.length})
        </button>
      </div>

      {/* -------------------------------------------------------------------- */}
      {/* TAB 1: FORECAST & PROJECTIONS                                        */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'forecast' && currentForecast && (
        <div className="space-y-6">
          {/* Farmer Decision Advisory Card */}
          <div
            className={`rounded-2xl border p-5 shadow-sm ${
              currentForecast.recommendation === 'HOLD & STORE'
                ? 'bg-emerald-50/60 border-emerald-200'
                : currentForecast.recommendation === 'SELL IMMEDIATELY'
                ? 'bg-rose-50/60 border-rose-200'
                : 'bg-amber-50/60 border-amber-200'
            }`}
          >
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-xs font-black uppercase tracking-wider ${
                      currentForecast.recommendation === 'HOLD & STORE'
                        ? 'bg-emerald-600 text-white'
                        : currentForecast.recommendation === 'SELL IMMEDIATELY'
                        ? 'bg-rose-600 text-white'
                        : 'bg-amber-600 text-white'
                    }`}
                  >
                    Action Recommendation: {currentForecast.recommendation}
                  </span>
                  <span className="text-xs font-bold text-slate-700">
                    Optimal Window: <strong>{currentForecast.optimal_selling_window}</strong>
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-relaxed font-medium">
                  {currentForecast.actionable_advisory}
                </p>
              </div>

              <div className="bg-white/90 p-3 rounded-xl border border-slate-200/80 shrink-0 text-center text-xs space-y-0.5">
                <div className="text-[10px] text-slate-500 uppercase font-bold">Model Used</div>
                <div className="font-extrabold text-slate-900">{currentForecast.model_name}</div>
                <div className="text-[10px] text-emerald-700 font-semibold">
                  MAPE: {currentForecast.evaluation_metrics.mape}% (Backtested)
                </div>
              </div>
            </div>
          </div>

          {/* Interactive Trajectory SVG Chart */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-emerald-600" />
                  Historical vs Predicted Price Trajectory ({selectedCrop} at {selectedMandi})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Solid Line: Observed AGMARKNET Daily Prices · Dashed Line: Projected Target · Shaded Area: 95% Confidence Interval
                </p>
              </div>

              {/* Chart Legend */}
              <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-1 bg-slate-700 rounded-full inline-block" />
                  <span>Observed Rate</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-1 bg-emerald-600 border-dashed border-b-2 border-emerald-600 inline-block" />
                  <span>Predicted Modal</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="w-3 h-3 bg-emerald-100 border border-emerald-300 rounded inline-block" />
                  <span>95% CI Range</span>
                </div>
              </div>
            </div>

            {/* SVG Visual Canvas */}
            {chartData && (
              <div className="relative w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                  className="w-full h-auto min-w-[700px] select-none"
                >
                  <defs>
                    <linearGradient id="ciGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity="0.25" />
                      <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
                    </linearGradient>
                  </defs>

                  {/* Horizontal Grid Lines */}
                  {chartData.yGridTicks.map((tick, i) => (
                    <g key={i}>
                      <line
                        x1={chartData.padding.left}
                        y1={tick.y}
                        x2={chartData.width - chartData.padding.right}
                        y2={tick.y}
                        stroke="#e2e8f0"
                        strokeDasharray="4 4"
                      />
                      <text
                        x={chartData.padding.left - 8}
                        y={tick.y + 4}
                        textAnchor="end"
                        className="text-[10px] fill-slate-400 font-semibold"
                      >
                        ₹{tick.val.toLocaleString('en-IN')}
                      </text>
                    </g>
                  ))}

                  {/* Vertical Forecast Horizon Boundary Line */}
                  <line
                    x1={chartData.lastHistCoord.x}
                    y1={chartData.padding.top}
                    x2={chartData.lastHistCoord.x}
                    y2={chartData.height - chartData.padding.bottom}
                    stroke="#10b981"
                    strokeWidth="1.5"
                    strokeDasharray="2 2"
                  />
                  <text
                    x={chartData.lastHistCoord.x}
                    y={chartData.padding.top - 8}
                    textAnchor="middle"
                    className="text-[10px] fill-emerald-800 font-extrabold uppercase tracking-wider"
                  >
                    Today (Forecast Start)
                  </text>

                  {/* 95% Confidence Interval Shaded Polygon */}
                  <polygon points={chartData.ciPolygon} fill="url(#ciGradient)" />

                  {/* Historical Observed Solid Path */}
                  <path
                    d={chartData.histPath}
                    fill="none"
                    stroke="#334155"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Forecast Predicted Dashed Path */}
                  <path
                    d={chartData.predPath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2.5"
                    strokeDasharray="6 4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {/* Historical Data Circle Dots */}
                  {chartData.histCoords.map((c, i) => (
                    <circle
                      key={`hist-${i}`}
                      cx={c.x}
                      cy={c.y}
                      r="3.5"
                      fill="#ffffff"
                      stroke="#334155"
                      strokeWidth="2"
                      className="cursor-pointer transition-transform hover:scale-150"
                      onMouseEnter={() =>
                        setHoveredPoint({
                          type: 'hist',
                          date: c.point.date,
                          price: c.point.modal_price,
                        })
                      }
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                  ))}

                  {/* Forecast Data Circle Dots */}
                  {chartData.predCoords.map((c, i) => (
                    <circle
                      key={`pred-${i}`}
                      cx={c.x}
                      cy={c.y}
                      r="4"
                      fill="#10b981"
                      stroke="#ffffff"
                      strokeWidth="2"
                      className="cursor-pointer transition-transform hover:scale-150"
                      onMouseEnter={() =>
                        setHoveredPoint({
                          type: 'pred',
                          date: c.point.date,
                          price: c.point.predicted_modal,
                          lower95: c.point.lower_bound_95,
                          upper95: c.point.upper_bound_95,
                          dayOffset: c.point.day_offset,
                        })
                      }
                      onMouseLeave={() => setHoveredPoint(null)}
                    />
                  ))}
                </svg>

                {/* Tooltip Overlay */}
                {hoveredPoint && (
                  <div className="absolute top-2 right-4 bg-slate-900/90 text-white p-2.5 rounded-xl text-xs space-y-1 shadow-lg pointer-events-none backdrop-blur-xs">
                    <div className="text-[10px] text-slate-400 font-semibold">
                      {hoveredPoint.type === 'hist' ? 'Observed AGMARKNET Date' : `Forecast Day +${hoveredPoint.dayOffset}`}
                    </div>
                    <div className="font-bold">{hoveredPoint.date}</div>
                    <div className="text-emerald-400 font-extrabold text-sm">
                      ₹{hoveredPoint.price.toLocaleString('en-IN')}{' '}
                      <span className="text-[10px] text-white">/ quintal</span>
                    </div>
                    {hoveredPoint.lower95 !== undefined && (
                      <div className="text-[10px] text-slate-300">
                        95% Range: ₹{hoveredPoint.lower95.toFixed(0)} - ₹{hoveredPoint.upper95?.toFixed(0)}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Daily Forecast Schedule Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {selectedHorizon}-Day Step-by-Step Price Horizon Projections
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Detailed day-by-day estimates, statistical confidence envelope, and expected market arrival index.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                Source: AGMARKNET APMC Yard Historical Regressions
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Horizon Day</th>
                    <th className="py-2.5 px-3">Target Date</th>
                    <th className="py-2.5 px-3">Predicted Modal Price</th>
                    <th className="py-2.5 px-3">80% Conf. Bound</th>
                    <th className="py-2.5 px-3">95% Conf. Bound</th>
                    <th className="py-2.5 px-3">Arrival Index</th>
                    <th className="py-2.5 px-3">Signal</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {currentForecast.forecast_series.map((point) => {
                    const delta = point.predicted_modal - currentForecast.baseline_modal_price;
                    return (
                      <tr key={point.day_offset} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-3 font-bold text-slate-700">
                          Day +{point.day_offset}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-600">{point.date}</td>
                        <td className="py-2.5 px-3 font-extrabold text-slate-900">
                          ₹{point.predicted_modal.toLocaleString('en-IN')}{' '}
                          <span
                            className={`text-[10px] ml-1 font-semibold ${
                              delta >= 0 ? 'text-emerald-700' : 'text-rose-700'
                            }`}
                          >
                            ({delta >= 0 ? '+' : ''}₹{delta.toFixed(0)})
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-medium">
                          ₹{point.lower_bound_80.toFixed(0)} - ₹{point.upper_bound_80.toFixed(0)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">
                          ₹{point.lower_bound_95.toFixed(0)} - ₹{point.upper_bound_95.toFixed(0)}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600">
                          <span className="font-semibold">{point.expected_arrival_index.toFixed(0)}</span>{' '}
                          <span className="text-[10px] text-slate-400">
                            ({point.expected_arrival_index > 100 ? 'High' : 'Tight'})
                          </span>
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full ${
                              point.trend_signal === 'BULLISH'
                                ? 'bg-emerald-100 text-emerald-800'
                                : point.trend_signal === 'BEARISH'
                                ? 'bg-rose-100 text-rose-800'
                                : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {point.trend_signal}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Disclaimer Ribbon */}
            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200/80 text-[11px] text-amber-900 flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <strong>Statistical Disclaimer:</strong> {currentForecast.disclaimer}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 2: HISTORICAL MARKET ANALYSIS                                    */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'historical' && historicalData && (
        <div className="space-y-6">
          {/* Key Historical Statistics */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Current Modal</div>
              <div className="text-xl font-black text-slate-900 mt-1">
                ₹{historicalData.current_modal_price.toLocaleString('en-IN')}/qtl
              </div>
              <div className="text-[10px] text-emerald-700 font-semibold mt-0.5">Today's Benchmark</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">30-Day Period High</div>
              <div className="text-xl font-black text-emerald-700 mt-1">
                ₹{historicalData.period_high_price.toLocaleString('en-IN')}/qtl
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Peak rate reached</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">30-Day Period Low</div>
              <div className="text-xl font-black text-rose-700 mt-1">
                ₹{historicalData.period_low_price.toLocaleString('en-IN')}/qtl
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Trough rate observed</div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Period Average</div>
              <div className="text-xl font-black text-slate-900 mt-1">
                ₹{historicalData.period_avg_price.toLocaleString('en-IN')}/qtl
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                Volatility: <strong>{historicalData.volatility_pct}%</strong>
              </div>
            </div>

            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
              <div className="text-[11px] font-bold text-slate-500 uppercase">Arrival Correlation</div>
              <div className="text-xl font-black text-slate-900 mt-1">
                {historicalData.arrival_correlation.toFixed(2)}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">Negative Elasticity</div>
            </div>
          </div>

          {/* Historical Data Table */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Past 30-Day APMC Mandi Trading Records
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Directly ingested from official AGMARKNET reporting feeds for {selectedCrop} ({selectedMandi}).
                </p>
              </div>
              <span className="text-[11px] font-bold px-2.5 py-1 bg-emerald-100 text-emerald-800 rounded-md">
                Verified AGMARKNET Records
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200 max-h-[420px] overflow-y-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 sticky top-0 uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Modal Price (₹/qtl)</th>
                    <th className="py-2.5 px-3">Min Price (₹/qtl)</th>
                    <th className="py-2.5 px-3">Max Price (₹/qtl)</th>
                    <th className="py-2.5 px-3">Arrivals (Tonnes)</th>
                    <th className="py-2.5 px-3">Spread (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {historicalData.historical_points.slice().reverse().map((point, idx) => {
                    const spread = point.max_price - point.min_price;
                    return (
                      <tr key={idx} className="hover:bg-slate-50/60 transition-colors">
                        <td className="py-2.5 px-3 font-semibold text-slate-800">{point.date}</td>
                        <td className="py-2.5 px-3 font-extrabold text-emerald-800">
                          ₹{point.modal_price.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-medium">
                          ₹{point.min_price.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-600 font-medium">
                          ₹{point.max_price.toLocaleString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700 font-semibold">
                          {point.arrival_tonnes.toFixed(1)} MT
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 font-medium">
                          ₹{spread.toFixed(0)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 3: MODEL PERFORMANCE & BENCHMARKS                                */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'evaluation' && (
        <div className="space-y-6">
          {/* Methodology Card */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-2">
            <div className="flex items-center gap-2">
              <span className="p-1 rounded-md bg-emerald-100 text-emerald-800">
                <Award className="w-5 h-5 text-emerald-700" />
              </span>
              <h3 className="text-sm font-bold text-slate-900">
                Rigorous Statistical Model Validation & Backtest Standards
              </h3>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              Every forecasting model in AgriMind AI is subjected to a strict <strong>14-day rolling walk-forward out-of-sample backtest</strong>.
              The model is trained strictly on earlier observations, forecasts the subsequent 14 days, and is validated against actual verified AGMARKNET prices.
              We never report synthetic or untested accuracy figures.
            </p>
          </div>

          {/* Model Comparison Table */}
          {modelBenchmarks && (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Comparative Model Evaluation for {selectedCrop} ({selectedMandi})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Tested against {modelBenchmarks.evaluation_dataset}
                  </p>
                </div>
                <div className="px-3 py-1 bg-emerald-100 text-emerald-800 text-xs font-bold rounded-lg border border-emerald-200">
                  Recommended: {modelBenchmarks.recommended_model}
                </div>
              </div>

              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Model Name</th>
                      <th className="py-3 px-4">Model Architecture & Logic</th>
                      <th className="py-3 px-4">MAE (₹/qtl)</th>
                      <th className="py-3 px-4">RMSE (₹/qtl)</th>
                      <th className="py-3 px-4">MAPE (%)</th>
                      <th className="py-3 px-4">Directional Hit Rate</th>
                      <th className="py-3 px-4">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {modelBenchmarks.models.map((model) => {
                      const isRecommended = model.model_name === modelBenchmarks.recommended_model;
                      return (
                        <tr
                          key={model.model_type}
                          className={`hover:bg-slate-50/60 transition-colors ${
                            isRecommended ? 'bg-emerald-50/40' : ''
                          }`}
                        >
                          <td className="py-3 px-4 font-bold text-slate-900">
                            {model.model_name}
                            {isRecommended && (
                              <span className="ml-2 px-1.5 py-0.5 rounded text-[10px] bg-emerald-600 text-white font-extrabold">
                                Top Pick
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-slate-600 text-[11px] max-w-xs">
                            {model.model_description}
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-800">₹{model.mae.toFixed(1)}</td>
                          <td className="py-3 px-4 font-semibold text-slate-700">₹{model.rmse.toFixed(1)}</td>
                          <td className="py-3 px-4 font-extrabold text-emerald-800">
                            {model.mape.toFixed(2)}%
                          </td>
                          <td className="py-3 px-4 font-bold text-slate-800">
                            {model.directional_accuracy_pct.toFixed(1)}%
                          </td>
                          <td className="py-3 px-4">
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 flex items-center gap-1 w-fit">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Validated
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* TAB 4: PREDICTION HISTORY & ADVISORY REPORTS                          */}
      {/* -------------------------------------------------------------------- */}
      {activeTab === 'history' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Forecast Prediction Runs & Advisory Archive
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Audit trail of econometric models evaluated for Nashik and surrounding agricultural zones.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 font-bold border-b border-slate-200 uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-2.5 px-3">Run Date</th>
                  <th className="py-2.5 px-3">Crop & Market</th>
                  <th className="py-2.5 px-3">Horizon & Model</th>
                  <th className="py-2.5 px-3">Baseline Modal</th>
                  <th className="py-2.5 px-3">Predicted Target</th>
                  <th className="py-2.5 px-3">Recommendation</th>
                  <th className="py-2.5 px-3">MAPE (%)</th>
                  <th className="py-2.5 px-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyList.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                    <td className="py-2.5 px-3 text-slate-500 font-medium">
                      {item.created_at.split('T')[0]}
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-bold text-slate-900">{item.commodity}</div>
                      <div className="text-[11px] text-slate-500">{item.market}</div>
                    </td>
                    <td className="py-2.5 px-3">
                      <div className="font-semibold text-slate-800">{item.forecast_horizon_days} Days</div>
                      <div className="text-[11px] text-slate-500">{item.model_name}</div>
                    </td>
                    <td className="py-2.5 px-3 font-semibold text-slate-700">
                      ₹{item.baseline_modal_price.toLocaleString('en-IN')}
                    </td>
                    <td className="py-2.5 px-3 font-extrabold text-slate-900">
                      ₹{item.predicted_modal_price.toLocaleString('en-IN')}{' '}
                      <span
                        className={`text-[10px] font-bold ${
                          item.price_change_pct >= 0 ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        ({item.price_change_pct >= 0 ? '+' : ''}
                        {item.price_change_pct.toFixed(1)}%)
                      </span>
                    </td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`text-[10px] font-black px-2 py-0.5 rounded-md ${
                          item.recommendation === 'HOLD & STORE'
                            ? 'bg-emerald-100 text-emerald-800'
                            : item.recommendation === 'SELL IMMEDIATELY'
                            ? 'bg-rose-100 text-rose-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {item.recommendation}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">{item.mape.toFixed(2)}%</td>
                    <td className="py-2.5 px-3 text-right">
                      <button
                        onClick={() => handleToggleSave(item.id)}
                        className={`p-1.5 rounded-lg transition-colors ${
                          item.is_saved
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'text-slate-400 hover:text-slate-700 hover:bg-slate-100'
                        }`}
                        title={item.is_saved ? 'Bookmarked' : 'Bookmark'}
                      >
                        {item.is_saved ? (
                          <BookmarkCheck className="w-4 h-4 text-emerald-700" />
                        ) : (
                          <Bookmark className="w-4 h-4" />
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* -------------------------------------------------------------------- */}
      {/* EXPORT ADVISORY REPORT MODAL                                         */}
      {/* -------------------------------------------------------------------- */}
      {showExportModal && currentForecast && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <span className="p-1 rounded bg-emerald-100 text-emerald-800">
                  <FileText className="w-4 h-4 text-emerald-700" />
                </span>
                <h3 className="text-base font-extrabold text-slate-900">
                  Agricultural Price Advisory Bulletin
                </h3>
              </div>
              <button
                onClick={() => setShowExportModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm font-bold"
              >
                ✕
              </button>
            </div>

            <div className="space-y-3 text-xs text-slate-700">
              <div className="p-3 bg-slate-50 rounded-xl space-y-1">
                <div className="flex justify-between font-bold text-slate-900">
                  <span>Commodity: {currentForecast.commodity} ({currentForecast.variety})</span>
                  <span>Horizon: {currentForecast.forecast_horizon_days} Days</span>
                </div>
                <div className="text-slate-600">
                  Market: {currentForecast.market}, {currentForecast.district}, {currentForecast.state}
                </div>
                <div className="text-slate-500 text-[10px]">
                  Generated: {currentForecast.generated_at} · Agency: {currentForecast.data_source}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3 border border-slate-200 rounded-xl">
                  <div className="text-slate-500 font-semibold">Baseline Modal Rate</div>
                  <div className="text-lg font-black text-slate-900">
                    ₹{currentForecast.baseline_modal_price.toLocaleString('en-IN')}/qtl
                  </div>
                </div>
                <div className="p-3 border border-slate-200 rounded-xl">
                  <div className="text-slate-500 font-semibold">Predicted Target Rate</div>
                  <div className="text-lg font-black text-emerald-700">
                    ₹{currentForecast.predicted_modal_price.toLocaleString('en-IN')}/qtl
                  </div>
                </div>
              </div>

              <div className="p-3 bg-emerald-50 rounded-xl border border-emerald-200 space-y-1">
                <div className="font-extrabold text-emerald-900">
                  Recommendation: {currentForecast.recommendation}
                </div>
                <div className="font-bold text-emerald-800 text-[11px]">
                  Window: {currentForecast.optimal_selling_window}
                </div>
                <p className="text-[11px] text-emerald-800 leading-relaxed">
                  {currentForecast.actionable_advisory}
                </p>
              </div>

              <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-2">
                Disclaimer: {currentForecast.disclaimer}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
              <button
                onClick={() => setShowExportModal(false)}
                className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl"
              >
                Close
              </button>
              <button
                onClick={() => {
                  window.print();
                }}
                className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold rounded-xl flex items-center gap-1.5"
              >
                <Printer className="w-3.5 h-3.5" />
                Print / Save PDF
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
