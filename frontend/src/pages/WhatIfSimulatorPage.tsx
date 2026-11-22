import React, { useState, useEffect, useMemo } from 'react';
import {
  Sparkles,
  Sliders,
  Plus,
  Trash2,
  Copy,
  Edit3,
  Layers,
  Compass,
  CheckCircle2,
  AlertCircle,
  Info,
  Scale,
  RotateCcw,
  Loader2,
  X,
  Sprout,
  Calendar,
  Clock,
  CloudSun,
  Thermometer,
  Eye,
  ShieldAlert,
} from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { FarmScene } from '../modules/digital-twin/FarmScene';
import { farmApi } from '../services/api';
import { scenarioApi } from '../services/scenarioApi';
import {
  Farm,
  Plot,
  WhatIfScenario,
  WhatIfScenarioInput,
  FarmBaselineData,
  ScenarioComparisonResult,
  CostBreakdown,
  CropType,
  GrowthStage,
  FarmWeatherResponse,
  ScenarioSimulationResult,
  ScenarioGrowthComparisonResult,
} from '../types';
import { CropBaselineBenchmark } from '../types/profitability';

const CROP_OPTIONS = [
  'Maize',
  'Soybean',
  'Wheat',
  'Rice',
  'Sugarcane',
  'Cotton',
  'Groundnut',
  'Tomato',
  'Chilli',
  'Mustard',
  'Chickpea',
];

const IRRIGATION_OPTIONS = [
  'Drip Irrigation',
  'Sprinkler Irrigation',
  'Flood Irrigation',
  'Furrow Irrigation',
  'Rainfed',
];

const SOIL_OPTIONS = [
  'Black Cotton Soil',
  'Alluvial Loam',
  'Red Sandy Loam',
  'Clay Loam',
  'Laterite Soil',
  'Silty Clay',
];

const DEFAULT_COSTS: CostBreakdown = {
  seed_cost: 3200,
  fertilizer_cost: 5400,
  pesticide_cost: 2100,
  labour_cost: 6500,
  irrigation_cost: 2200,
  machinery_cost: 4200,
  other_cost: 1400,
};

const formatDateStr = (dateStr?: string | null) => {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    return isNaN(d.getTime())
      ? dateStr
      : d.toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' });
  } catch {
    return dateStr;
  }
};

export const WhatIfSimulatorPage: React.FC = () => {
  // Farm & Plot Selection State
  const [farms, setFarms] = useState<Farm[]>([]);
  const [selectedFarmId, setSelectedFarmId] = useState<string>('');
  const [plots, setPlots] = useState<Plot[]>([]);
  const [selectedPlotId, setSelectedPlotId] = useState<string>('');
  const [loadingFarms, setLoadingFarms] = useState<boolean>(true);

  // Baseline & Scenario Data State
  const [baseline, setBaseline] = useState<FarmBaselineData | null>(null);
  const [loadingBaseline, setLoadingBaseline] = useState<boolean>(false);
  const [scenarios, setScenarios] = useState<WhatIfScenario[]>([]);
  const [loadingScenarios, setLoadingScenarios] = useState<boolean>(false);
  const [selectedScenarioIds, setSelectedScenarioIds] = useState<string[]>([]);
  const [comparison, setComparison] = useState<ScenarioComparisonResult | null>(null);
  const [loadingComparison, setLoadingComparison] = useState<boolean>(false);
  const [benchmarks, setBenchmarks] = useState<CropBaselineBenchmark[]>([]);

  // Modal State for Create/Edit
  const [isModalOpen, setIsModalOpen] = useState<boolean>(false);
  const [editingScenarioId, setEditingScenarioId] = useState<string | null>(null);
  const [modalTitle, setModalTitle] = useState<string>('Build Alternative Scenario');

  // Form State
  const [formName, setFormName] = useState<string>('');
  const [formDesc, setFormDesc] = useState<string>('');
  const [formCrop, setFormCrop] = useState<string>('Soybean');
  const [formVariety, setFormVariety] = useState<string>('JS-335');
  const [formArea, setFormArea] = useState<number>(3.0);
  const [formPlantingDate, setFormPlantingDate] = useState<string>('');
  const [formIrrigation, setFormIrrigation] = useState<string>('Drip Irrigation');
  const [formSoil, setFormSoil] = useState<string>('Black Cotton Soil');
  const [formIsCostPerAcre, setFormIsCostPerAcre] = useState<boolean>(true);
  const [formCosts, setFormCosts] = useState<CostBreakdown>(DEFAULT_COSTS);
  const [formYield, setFormYield] = useState<number>(12.0);
  const [formPrice, setFormPrice] = useState<number>(4892.0);
  const [formSaving, setFormSaving] = useState<boolean>(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Live Weather State for Selected Farm
  const [farmWeather, setFarmWeather] = useState<FarmWeatherResponse | null>(null);

  // Simulation Workstation Modal State (Stage 2)
  const [activeSimulation, setActiveSimulation] = useState<ScenarioSimulationResult | null>(null);
  const [isSimModalOpen, setIsSimModalOpen] = useState<boolean>(false);
  const [simulatingScenarioId, setSimulatingScenarioId] = useState<string | null>(null);
  const [simModalTab, setSimModalTab] = useState<'3d' | 'timeline' | 'weather'>('3d');
  const [previewTimelineDay, setPreviewTimelineDay] = useState<number>(30);
  const [previewStageOverride, setPreviewStageOverride] = useState<GrowthStage | null>(null);

  // Growth Comparison State (Stage 2)
  const [comparisonTab, setComparisonTab] = useState<'economic' | 'growth'>('economic');
  const [growthComparison, setGrowthComparison] = useState<ScenarioGrowthComparisonResult | null>(null);
  const [loadingGrowthComp, setLoadingGrowthComp] = useState<boolean>(false);

  // Ad-hoc simulation preview in Create/Edit Modal
  const [adhocSimulation, setAdhocSimulation] = useState<ScenarioSimulationResult | null>(null);
  const [runningAdhocSim, setRunningAdhocSim] = useState<boolean>(false);

  // 1. Initial Load: Fetch Farms and Benchmarks
  useEffect(() => {
    const init = async () => {
      setLoadingFarms(true);
      try {
        const [farmList, bmList] = await Promise.all([
          farmApi.getFarms(),
          scenarioApi.getBenchmarks().catch(() => []),
        ]);
        setFarms(farmList);
        setBenchmarks(bmList);
        if (farmList.length > 0) {
          setSelectedFarmId(farmList[0].id);
        }
      } catch (err) {
        console.error('Failed to load farms', err);
        setErrorMsg('Unable to retrieve farm records from PostgreSQL.');
      } finally {
        setLoadingFarms(false);
      }
    };
    init();
  }, []);

  // 2. When Selected Farm Changes: Load Plots, Scenarios, and Baseline
  useEffect(() => {
    if (!selectedFarmId) return;

    const loadFarmData = async () => {
      try {
        const [plotList, weatherRes] = await Promise.all([
          farmApi.getPlots(selectedFarmId),
          farmApi.getFarmWeather(selectedFarmId).catch(() => null),
        ]);
        setPlots(plotList);
        setFarmWeather(weatherRes);
        // Default to first plot if available
        if (plotList.length > 0) {
          setSelectedPlotId(plotList[0].id);
        } else {
          setSelectedPlotId('');
        }
      } catch (err) {
        console.error('Failed to fetch plots or weather for farm', err);
        setPlots([]);
        setSelectedPlotId('');
      }

      await loadScenarios(selectedFarmId);
    };

    loadFarmData();
  }, [selectedFarmId]);

  // 3. When Selected Plot or Farm Changes: Load Real Baseline
  useEffect(() => {
    if (!selectedFarmId) return;

    const loadBaseline = async () => {
      setLoadingBaseline(true);
      try {
        const base = await scenarioApi.getFarmBaseline(selectedFarmId, selectedPlotId || undefined);
        setBaseline(base);
        // Also pre-fill form area if not custom
        if (base.plot_area_acres) {
          setFormArea(base.plot_area_acres);
        } else if (base.total_acres) {
          setFormArea(base.total_acres);
        }
      } catch (err) {
        console.error('Failed to load farm baseline', err);
      } finally {
        setLoadingBaseline(false);
      }
    };

    loadBaseline();
  }, [selectedFarmId, selectedPlotId]);

  // Load scenarios for current farm
  const loadScenarios = async (farmId: string) => {
    setLoadingScenarios(true);
    try {
      const list = await scenarioApi.getScenarios(farmId);
      setScenarios(list);
      // Auto-select up to first 2 scenarios for immediate comparison
      if (list.length > 0) {
        setSelectedScenarioIds(list.slice(0, 2).map((s) => s.id));
      } else {
        setSelectedScenarioIds([]);
        setComparison(null);
        setGrowthComparison(null);
      }
    } catch (err) {
      console.error('Failed to load scenarios', err);
    } finally {
      setLoadingScenarios(false);
    }
  };

  // 4. Run Comparison when selected scenarios change
  useEffect(() => {
    if (!selectedFarmId || selectedScenarioIds.length === 0) {
      setComparison(null);
      setGrowthComparison(null);
      return;
    }

    const runCompare = async () => {
      setLoadingComparison(true);
      setLoadingGrowthComp(true);
      try {
        const [comp, growthComp] = await Promise.all([
          scenarioApi.compareScenarios(
            selectedFarmId,
            selectedScenarioIds,
            selectedPlotId || undefined
          ),
          scenarioApi.compareScenarioGrowth(
            selectedFarmId,
            selectedScenarioIds,
            selectedPlotId || undefined
          ).catch((err) => {
            console.warn('Growth comparison error', err);
            return null;
          }),
        ]);
        setComparison(comp);
        setGrowthComparison(growthComp);
      } catch (err) {
        console.error('Comparison error', err);
      } finally {
        setLoadingComparison(false);
        setLoadingGrowthComp(false);
      }
    };

    runCompare();
  }, [selectedFarmId, selectedPlotId, selectedScenarioIds]);

  // Run simulation for a saved scenario
  const handleRunSimulation = async (scenario: WhatIfScenario) => {
    setSimulatingScenarioId(scenario.id);
    try {
      const res = await scenarioApi.simulateSavedScenario(scenario.id);
      setActiveSimulation(res);
      setPreviewStageOverride(null);
      setPreviewTimelineDay(res.days_after_planting || 0);
      setIsSimModalOpen(true);
      setSimModalTab('3d');
    } catch (err) {
      console.error('Failed to run simulation', err);
      alert('Unable to calculate agricultural simulation. Check server connection.');
    } finally {
      setSimulatingScenarioId(null);
    }
  };

  // Run ad-hoc simulation in create/edit modal
  const handleTestAdhocSimulation = async () => {
    if (!selectedFarmId) return;
    setRunningAdhocSim(true);
    try {
      const res = await scenarioApi.simulateAdhocScenario({
        farm_id: selectedFarmId,
        plot_id: selectedPlotId || undefined,
        scenario_id: editingScenarioId || undefined,
        crop_type: formCrop,
        crop_variety: formVariety.trim() || undefined,
        planting_date: formPlantingDate ? `${formPlantingDate}T00:00:00Z` : undefined,
        area_acres: formArea,
        irrigation_type: formIrrigation,
        soil_type: formSoil,
      });
      setAdhocSimulation(res);
    } catch (err) {
      console.error('Ad-hoc simulation error', err);
      alert('Failed to simulate ad-hoc scenario. Check inputs.');
    } finally {
      setRunningAdhocSim(false);
    }
  };

  // Scrub timeline day for interactive 3D digital twin preview following crop-specific milestones
  const handleScrubDay = (day: number) => {
    setPreviewTimelineDay(day);
    if (!activeSimulation) return;

    const milestones = activeSimulation.timeline_milestones;
    const totalDays = activeSimulation.harvest_window?.total_crop_duration_days || 100;

    if (milestones && milestones.length > 0) {
      // Find milestone containing this day
      let matchedMilestone = milestones.find((m) => {
        const sDay = m.start_day ?? 0;
        const eDay = m.end_day ?? totalDays;
        return day >= sDay && day <= eDay;
      });

      // If scrubbed day is before the first milestone start (e.g. Day 0)
      if (!matchedMilestone && day <= (milestones[0].start_day ?? 0)) {
        matchedMilestone = milestones[0];
      }

      // If scrubbed day is past the end of all milestones
      if (!matchedMilestone && day >= (milestones[milestones.length - 1].end_day ?? totalDays)) {
        matchedMilestone = milestones[milestones.length - 1];
      }

      if (matchedMilestone && matchedMilestone.visual_stage) {
        setPreviewStageOverride(matchedMilestone.visual_stage as GrowthStage);
        return;
      }
    }

    // Graceful fallback if milestone data is unavailable
    const progressFraction = Math.min(1.0, Math.max(0, day / totalDays));
    if (progressFraction <= 0.1) {
      setPreviewStageOverride('Seedling');
    } else if (progressFraction <= 0.4) {
      setPreviewStageOverride('Vegetative');
    } else if (progressFraction <= 0.75) {
      setPreviewStageOverride('Flowering');
    } else if (progressFraction < 1.0) {
      setPreviewStageOverride('Maturity');
    } else {
      setPreviewStageOverride('Harvested');
    }
  };

  // Pre-fill benchmark costs when user changes crop
  const handleCropChange = (newCrop: string) => {
    setFormCrop(newCrop);
    const bm = benchmarks.find((b) => b.crop_name.toLowerCase().includes(newCrop.toLowerCase()));
    if (bm) {
      setFormYield(bm.default_yield_qtl_acre);
      setFormPrice(bm.default_price_qtl);
      setFormCosts({
        seed_cost: bm.costs_per_acre.seed_cost,
        fertilizer_cost: bm.costs_per_acre.fertilizer_cost,
        pesticide_cost: bm.costs_per_acre.pesticide_cost,
        labour_cost: bm.costs_per_acre.labour_cost,
        irrigation_cost: bm.costs_per_acre.irrigation_cost,
        machinery_cost: bm.costs_per_acre.machinery_cost,
        other_cost: bm.costs_per_acre.other_cost,
      });
    }
  };

  // Reset form to Baseline values
  const handleResetToBaseline = () => {
    if (!baseline) return;
    setFormCrop(baseline.current_crop || 'Maize');
    setFormVariety(baseline.crop_variety || '');
    setFormArea(baseline.plot_area_acres || baseline.total_acres || 3.0);
    setFormIrrigation(baseline.irrigation_type || 'Drip Irrigation');
    setFormSoil(baseline.soil_type || 'Black Cotton Soil');
    if (baseline.planting_date) {
      setFormPlantingDate(baseline.planting_date.split('T')[0]);
    }
    setActionSuccessMsg('Reset scenario inputs to match current farm baseline!');
    setTimeout(() => setActionSuccessMsg(null), 3500);
  };

  // Open Create Modal
  const openCreateModal = () => {
    setEditingScenarioId(null);
    setModalTitle('Build Alternative Agricultural Scenario');
    setFormName(`Scenario ${scenarios.length + 1}: Shift to ${formCrop}`);
    setFormDesc('Hypothetical agronomic and economic simulation.');
    setIsModalOpen(true);
  };

  // Open Edit Modal
  const openEditModal = (s: WhatIfScenario) => {
    setEditingScenarioId(s.id);
    setModalTitle(`Edit Scenario: ${s.name}`);
    setFormName(s.name);
    setFormDesc(s.description || '');
    setFormCrop(s.crop_type);
    setFormVariety(s.crop_variety || '');
    setFormArea(s.area_acres);
    setFormPlantingDate(s.planting_date ? s.planting_date.split('T')[0] : '');
    setFormIrrigation(s.irrigation_type || 'Drip Irrigation');
    setFormSoil(s.soil_type || 'Black Cotton Soil');
    setFormIsCostPerAcre(s.is_cost_per_acre);
    setFormCosts(s.costs);
    setFormYield(s.expected_yield_per_acre || 0);
    setFormPrice(s.expected_selling_price_per_qtl || 0);
    setIsModalOpen(true);
  };

  // Submit Create or Edit Scenario
  const handleSaveScenario = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFarmId) return;
    if (!formName.trim()) {
      alert('Please enter a meaningful scenario name.');
      return;
    }
    if (formArea <= 0) {
      alert('Cultivated area must be greater than zero.');
      return;
    }

    setFormSaving(true);
    try {
      const payload: WhatIfScenarioInput = {
        farm_id: selectedFarmId,
        plot_id: selectedPlotId || null,
        name: formName.trim(),
        description: formDesc.trim() || undefined,
        crop_type: formCrop,
        crop_variety: formVariety.trim() || undefined,
        area_acres: formArea,
        planting_date: formPlantingDate ? `${formPlantingDate}T00:00:00Z` : undefined,
        irrigation_type: formIrrigation,
        soil_type: formSoil,
        is_cost_per_acre: formIsCostPerAcre,
        costs: formCosts,
        expected_yield_per_acre: formYield > 0 ? formYield : undefined,
        expected_selling_price_per_qtl: formPrice > 0 ? formPrice : undefined,
      };

      if (editingScenarioId) {
        await scenarioApi.updateScenario(editingScenarioId, payload);
        setActionSuccessMsg(`Updated scenario "${formName}"! Original farm records remain unchanged.`);
      } else {
        const created = await scenarioApi.createScenario(payload);
        setActionSuccessMsg(`Created new scenario "${formName}"! (Original farm records preserved)`);
        setSelectedScenarioIds((prev) => [...prev, created.id]);
      }

      await loadScenarios(selectedFarmId);
      setIsModalOpen(false);
      setTimeout(() => setActionSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Failed to save scenario', err);
      alert('Failed to save scenario. Check inputs and database connection.');
    } finally {
      setFormSaving(false);
    }
  };

  // Duplicate Scenario
  const handleDuplicate = async (scenarioId: string) => {
    try {
      const dup = await scenarioApi.duplicateScenario(scenarioId);
      setActionSuccessMsg(`Duplicated scenario as "${dup.name}"!`);
      await loadScenarios(selectedFarmId);
      setSelectedScenarioIds((prev) => [...prev, dup.id]);
      setTimeout(() => setActionSuccessMsg(null), 3500);
    } catch (err) {
      console.error('Failed to duplicate scenario', err);
    }
  };

  // Delete Scenario
  const handleDelete = async (scenarioId: string, name: string) => {
    if (!confirm(`Are you sure you want to delete scenario "${name}"?`)) return;
    try {
      await scenarioApi.deleteScenario(scenarioId);
      setActionSuccessMsg(`Deleted scenario "${name}".`);
      setSelectedScenarioIds((prev) => prev.filter((id) => id !== scenarioId));
      await loadScenarios(selectedFarmId);
      setTimeout(() => setActionSuccessMsg(null), 3500);
    } catch (err) {
      console.error('Failed to delete scenario', err);
    }
  };

  // Toggle scenario selection for comparison
  const toggleScenarioSelect = (id: string) => {
    if (selectedScenarioIds.includes(id)) {
      setSelectedScenarioIds((prev) => prev.filter((x) => x !== id));
    } else {
      if (selectedScenarioIds.length >= 4) {
        alert('You can compare up to 4 scenarios side-by-side with the baseline.');
        return;
      }
      setSelectedScenarioIds((prev) => [...prev, id]);
    }
  };

  const activeFarm = farms.find((f) => f.id === selectedFarmId);
  const activePlot = plots.find((p) => p.id === selectedPlotId);

  // Computed Form Cost Total
  const formTotalCosts = useMemo(() => {
    const sum = Object.values(formCosts).reduce((acc, c) => acc + (Number(c) || 0), 0);
    return formIsCostPerAcre ? sum * formArea : sum;
  }, [formCosts, formIsCostPerAcre, formArea]);

  return (
    <div className="space-y-6 pb-16 max-w-[1700px] mx-auto">
      {/* 1. TOP HEADER & TELEMETRY */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700 bg-forest-50 px-2.5 py-0.5 rounded-full border border-forest-200">
              Module 1 · Agricultural Decision Support
            </span>
            <StatusBadge status={farms.length > 0 ? 'live' : 'demo'} />
          </div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-900 tracking-tight flex items-center gap-2">
            <Sliders className="w-6 h-6 text-emerald-600" />
            Farm What-If Decision Simulator
          </h1>
          <p className="text-xs text-slate-500 mt-0.5 max-w-2xl">
            Simulate alternative crops, planting dates, water allocation, and cultivation investments. Compare projected outcomes against your recorded farm baseline without modifying actual field records.
          </p>
        </div>

        {/* Global Action Bar */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={openCreateModal}
            disabled={!selectedFarmId}
            className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 text-white font-bold rounded-xl text-xs flex items-center gap-1.5 shadow-xs transition-colors"
          >
            <Plus className="w-4 h-4" /> Build Alternative Scenario
          </button>
        </div>
      </div>

      {/* SUCCESS / ERROR ALERTS */}
      {actionSuccessMsg && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}
      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* 2. FARM & PLOT SELECTION WORKBENCH */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-xs grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Farm Selector */}
        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">
            Target Farm (PostgreSQL Record)
          </label>
          <select
            value={selectedFarmId}
            onChange={(e) => setSelectedFarmId(e.target.value)}
            disabled={loadingFarms || farms.length === 0}
            className="w-full p-2 border border-slate-300 rounded-xl text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            {farms.length === 0 ? (
              <option value="">No farms configured</option>
            ) : (
              farms.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.name} ({f.total_acres} acres · {f.location_name})
                </option>
              ))
            )}
          </select>
        </div>

        {/* Plot Selector */}
        <div>
          <label className="text-[11px] font-bold text-slate-600 block mb-1">
            Subdivided Field Plot (Optional)
          </label>
          <select
            value={selectedPlotId}
            onChange={(e) => setSelectedPlotId(e.target.value)}
            disabled={plots.length === 0}
            className="w-full p-2 border border-slate-300 rounded-xl text-xs font-semibold bg-slate-50 focus:bg-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
          >
            <option value="">All Plots / Whole Farm Aggregate</option>
            {plots.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} ({p.area_acres} ac · {p.crop_type || 'Unspecified'})
              </option>
            ))}
          </select>
        </div>

        {/* Status Indicator */}
        <div className="flex items-center gap-3 p-2 bg-slate-50 rounded-xl border border-slate-200">
          <div className="w-8 h-8 rounded-lg bg-forest-800 text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="text-[10px] uppercase font-bold text-slate-400">Baseline Context</div>
            <div className="text-xs font-bold text-slate-800 truncate">
              {activeFarm ? `${activeFarm.name} · ${activePlot ? activePlot.name : 'Whole Farm'}` : 'Select a farm'}
            </div>
          </div>
        </div>
      </div>

      {/* 3. CURRENT FARM BASELINE SUMMARY CARD */}
      <div className="bg-gradient-to-br from-emerald-900 to-forest-950 text-white rounded-2xl p-6 shadow-sm relative overflow-hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-emerald-800/80 pb-4 mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-500 text-forest-950 flex items-center justify-center font-extrabold text-sm shadow-xs">
              BASE
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] uppercase tracking-wider font-bold text-emerald-400">
                  Actual Recorded Condition (PostgreSQL)
                </span>
                <span className="px-2 py-0.2 rounded-full text-[9px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                  Read-Only Reference
                </span>
              </div>
              <h2 className="text-lg font-extrabold">
                {baseline ? `${baseline.farm_name} ${baseline.plot_name ? `· ${baseline.plot_name}` : ''}` : 'Loading baseline...'}
              </h2>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[10px] text-emerald-300">Cultivated Baseline Area</div>
            <div className="text-xl font-extrabold">
              {baseline?.plot_area_acres || baseline?.total_acres || 0} Acres
            </div>
          </div>
        </div>

        {loadingBaseline ? (
          <div className="flex items-center justify-center py-6 gap-2 text-emerald-300 text-xs">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-400" />
            Retrieving PostgreSQL farm metadata and Member 3 financial ledger...
          </div>
        ) : baseline ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
            {/* Crop & Variety */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] text-emerald-300 block font-semibold mb-0.5">Current Crop</span>
              <span className="font-extrabold text-white text-sm">
                {baseline.current_crop || 'Maize'}
              </span>
              <span className="text-[10px] text-slate-300 block mt-0.5">
                {baseline.crop_variety ? `Variety: ${baseline.crop_variety}` : 'Variety: Unspecified'}
              </span>
            </div>

            {/* Irrigation & Soil */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] text-emerald-300 block font-semibold mb-0.5">Irrigation & Soil</span>
              <span className="font-bold text-white">
                {baseline.irrigation_type || 'Drip Irrigation'}
              </span>
              <span className="text-[10px] text-slate-300 block mt-0.5">
                {baseline.soil_type || 'Black Cotton Soil'}
              </span>
            </div>

            {/* Phenology Growth Cycle */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] text-emerald-300 block font-semibold mb-0.5">Phenology Baseline</span>
              <span className="font-bold text-white">
                ~{baseline.agronomic_baseline.typical_duration_days} Days Duration
              </span>
              <span className="text-[10px] text-slate-300 block mt-0.5">
                Target: {baseline.agronomic_baseline.total_gdd_maturity} GDD thermal units
              </span>
            </div>

            {/* Recorded Financial Baseline */}
            <div className="bg-white/5 rounded-xl p-3 border border-white/10">
              <span className="text-[10px] text-emerald-300 block font-semibold mb-0.5">
                Allocated Operational Expense
              </span>
              <span className="font-extrabold text-emerald-400 text-sm">
                ₹{baseline.financial_baseline.allocated_expenses.toLocaleString('en-IN')}
              </span>
              <span className="text-[9px] text-slate-300 block mt-0.5 truncate" title={baseline.financial_baseline.allocation_method}>
                {baseline.financial_baseline.has_recorded_expenses
                  ? `${baseline.financial_baseline.expense_count} ledger records (allocated)`
                  : 'No expenses logged (benchmark ready)'}
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* 4. SCENARIOS ROSTER & QUICK SELECTOR */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div>
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-600" />
              Hypothetical Scenarios for {activeFarm?.name || 'Selected Farm'}
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-bold">
                {scenarios.length}
              </span>
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Check the boxes below to compare scenarios side-by-side with your farm baseline.
            </p>
          </div>

          <button
            onClick={openCreateModal}
            className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center gap-1 self-start sm:self-auto shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" /> New Scenario
          </button>
        </div>

        {loadingScenarios ? (
          <div className="text-center py-8 text-xs text-slate-500 flex items-center justify-center gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-emerald-600" />
            Loading hypothetical scenarios...
          </div>
        ) : scenarios.length === 0 ? (
          <div className="text-center py-10 px-4 border-2 border-dashed border-slate-200 rounded-xl space-y-3">
            <div className="w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto font-bold text-lg">
              🌱
            </div>
            <div>
              <h4 className="text-xs font-bold text-slate-800">No Alternative Scenarios Yet</h4>
              <p className="text-[11px] text-slate-500 max-w-md mx-auto mt-0.5">
                Create your first hypothetical scenario to simulate what happens if you plant a different crop, shift your sowing date, or allocate different input investments.
              </p>
            </div>
            <button
              onClick={openCreateModal}
              className="px-4 py-2 bg-forest-900 hover:bg-forest-950 text-white font-bold text-xs rounded-xl transition-colors shadow-xs"
            >
              ＋ Build First Scenario
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {scenarios.map((s) => {
              const isSelected = selectedScenarioIds.includes(s.id);
              const totalCost = s.calculated_metrics?.total_expenses || 0;
              const netProfit = s.calculated_metrics?.net_profit;
              const duration = s.agronomic_timeline?.typical_duration_days || 110;

              return (
                <div
                  key={s.id}
                  className={`p-4 rounded-xl border transition-all relative ${
                    isSelected
                      ? 'border-emerald-500 bg-emerald-50/30 ring-1 ring-emerald-500'
                      : 'border-slate-200 hover:border-slate-300 bg-white'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <label className="flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleScenarioSelect(s.id)}
                        className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500"
                      />
                      <div>
                        <div className="text-xs font-bold text-slate-900 leading-tight">{s.name}</div>
                        <div className="text-[10px] text-slate-500 font-semibold mt-0.5">
                          {s.crop_type} {s.crop_variety ? `(${s.crop_variety})` : ''} · {s.area_acres} ac
                        </div>
                      </div>
                    </label>

                    {/* Actions Menu */}
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => openEditModal(s)}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                        title="Edit Scenario"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDuplicate(s.id)}
                        className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                        title="Duplicate Scenario"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleDelete(s.id, s.name)}
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                        title="Delete Scenario"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 pt-2.5 border-t border-slate-100 grid grid-cols-2 gap-2 text-[11px]">
                    <div>
                      <span className="text-slate-400 text-[10px] block">Hypothetical Investment</span>
                      <span className="font-extrabold text-slate-800">
                        ₹{totalCost.toLocaleString('en-IN')}
                      </span>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">Est. Net Margin</span>
                      {netProfit !== undefined && netProfit !== null ? (
                        <span
                          className={`font-extrabold ${
                            netProfit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          ₹{netProfit.toLocaleString('en-IN')}
                        </span>
                      ) : (
                        <span className="text-slate-400">Add yield & price</span>
                      )}
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">Duration</span>
                      <span className="font-semibold text-slate-700">~{duration} Days</span>
                    </div>

                    <div>
                      <span className="text-slate-400 text-[10px] block">Irrigation</span>
                      <span className="font-semibold text-slate-700">{s.irrigation_type}</span>
                    </div>
                  </div>

                  {/* Stage 2 Action: Simulate Growth & 3D Digital Twin Preview */}
                  <div className="mt-3 pt-2.5 border-t border-slate-100">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleRunSimulation(s);
                      }}
                      disabled={simulatingScenarioId === s.id}
                      className="w-full py-2 px-3 bg-gradient-to-r from-emerald-50 via-teal-50 to-emerald-100/70 hover:from-emerald-100 hover:to-emerald-200/90 text-emerald-950 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-1.5 border border-emerald-300 shadow-2xs group"
                    >
                      {simulatingScenarioId === s.id ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                          <span>Simulating Phenology...</span>
                        </>
                      ) : (
                        <>
                          <Sprout className="w-3.5 h-3.5 text-emerald-700 group-hover:scale-110 transition-transform" />
                          <span>Simulate Growth & 3D Twin</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* 5. SIDE-BY-SIDE SCENARIO COMPARISON WORKBENCH */}
      {comparison && comparison.scenarios.length > 0 && (
        <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-200">
                  Precision Decision Support
                </span>
                <span className="text-[10px] text-slate-400">Comparing {comparison.scenarios.length} Scenario(s) vs Baseline</span>
              </div>
              <h3 className="text-base font-extrabold text-slate-900 mt-1 flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                Scenario Comparison Matrix
                {loadingComparison && <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />}
              </h3>
            </div>

            {comparison.economic_summary && (
              <div className="px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                <span className="text-[10px] font-bold text-emerald-800 uppercase block">Optimal Net Return</span>
                <span className="font-extrabold text-forest-900">
                  {comparison.economic_summary.highest_profit_scenario} (₹{comparison.economic_summary.highest_net_profit?.toLocaleString('en-IN')})
                </span>
              </div>
            )}
          </div>

          {/* Perspective Toggle Tabs */}
          <div className="flex items-center gap-2 bg-slate-100 p-1 rounded-xl w-fit">
            <button
              onClick={() => setComparisonTab('economic')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                comparisonTab === 'economic'
                  ? 'bg-white shadow-xs text-emerald-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Scale className="w-3.5 h-3.5" />
              <span>Economic & Financial Projections</span>
            </button>
            <button
              onClick={() => setComparisonTab('growth')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 ${
                comparisonTab === 'growth'
                  ? 'bg-white shadow-xs text-emerald-900'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Sprout className="w-3.5 h-3.5 text-emerald-600" />
              <span>Crop Growth & Harvest Phenology</span>
              {loadingGrowthComp && <Loader2 className="w-3 h-3 animate-spin text-emerald-600" />}
            </button>
          </div>

          {/* TAB A: ECONOMIC COMPARISON GRID */}
          {comparisonTab === 'economic' && (
            <div className="overflow-x-auto pb-2">
              <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 min-w-[750px]">
                {/* Column 1: ACTUAL BASELINE */}
                <div className="bg-slate-50/80 rounded-2xl border-2 border-slate-300/80 p-4 space-y-4">
                  <div className="border-b border-slate-200 pb-2">
                    <span className="px-2 py-0.5 rounded text-[9px] font-extrabold bg-slate-200 text-slate-800 uppercase">
                      Real Baseline
                    </span>
                    <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                      {comparison.baseline.farm_name}
                    </h4>
                    <p className="text-[10px] text-slate-500">
                      {comparison.baseline.plot_name || 'Primary Farm'} (Actual Data)
                    </p>
                  </div>

                  {/* Agronomic Attributes */}
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Crop:</span>
                      <span className="font-bold text-slate-900">{comparison.baseline.current_crop}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Cultivated Area:</span>
                      <span className="font-bold text-slate-900">
                        {comparison.baseline.plot_area_acres || comparison.baseline.total_acres} ac
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Irrigation:</span>
                      <span className="font-semibold text-slate-800">{comparison.baseline.irrigation_type}</span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Crop Duration:</span>
                      <span className="font-semibold text-slate-800">
                        ~{comparison.baseline.agronomic_baseline.typical_duration_days} Days
                      </span>
                    </div>
                    <div className="flex justify-between py-1 border-b border-slate-200/60">
                      <span className="text-slate-500">Maturity Target:</span>
                      <span className="font-semibold text-slate-800">
                        {comparison.baseline.agronomic_baseline.total_gdd_maturity} GDD
                      </span>
                    </div>
                  </div>

                  {/* Financial Baseline */}
                  <div className="pt-2 border-t border-slate-200 space-y-1.5 text-xs">
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Historical Financials</div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Allocated Cost:</span>
                      <span className="font-extrabold text-slate-900">
                        ₹{comparison.baseline.financial_baseline.allocated_expenses.toLocaleString('en-IN')}
                      </span>
                    </div>
                    <div className="text-[9px] text-slate-400 leading-tight">
                      {comparison.baseline.financial_baseline.has_recorded_expenses
                        ? 'Proportionally derived from Member 3 ledger.'
                        : 'No expenses recorded in ledger yet.'}
                    </div>
                  </div>
                </div>

                {/* Columns 2+: ALTERNATIVE SCENARIOS */}
                {comparison.scenarios.map((scen, idx) => {
                  const diff = comparison.differences.find((d) => d.scenario_id === scen.id);
                  const metrics = scen.calculated_metrics;
                  const duration = scen.agronomic_timeline?.typical_duration_days || 110;
                  const gdd = scen.agronomic_timeline?.total_gdd_maturity || 1500;

                  return (
                    <div
                      key={scen.id}
                      className="bg-white rounded-2xl border-2 border-emerald-500/80 p-4 space-y-4 shadow-xs flex flex-col justify-between"
                    >
                      <div>
                        <div className="border-b border-slate-100 pb-2 flex items-center justify-between">
                          <div>
                            <span className="px-2 py-0.5 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-800 uppercase">
                              Alternative {String.fromCharCode(65 + idx)}
                            </span>
                            <h4 className="text-sm font-extrabold text-slate-900 mt-1 truncate" title={scen.name}>
                              {scen.name}
                            </h4>
                          </div>
                        </div>

                        {/* Agronomic Attributes with Deltas */}
                        <div className="space-y-2 text-xs mt-3">
                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Crop:</span>
                            <span className="font-bold text-emerald-800">
                              {scen.crop_type} {scen.crop_variety ? `(${scen.crop_variety})` : ''}
                            </span>
                          </div>

                          <div className="flex justify-between items-center py-1 border-b border-slate-100">
                            <span className="text-slate-500">Area:</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-bold text-slate-900">{scen.area_acres} ac</span>
                              {diff && diff.delta_area_acres !== 0 && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                    diff.delta_area_acres > 0
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-amber-50 text-amber-700'
                                  }`}
                                >
                                  {diff.delta_area_acres > 0 ? `+${diff.delta_area_acres}` : diff.delta_area_acres} ac
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex justify-between py-1 border-b border-slate-100">
                            <span className="text-slate-500">Irrigation:</span>
                            <span className="font-semibold text-slate-800">{scen.irrigation_type}</span>
                          </div>

                          <div className="flex justify-between items-center py-1 border-b border-slate-100">
                            <span className="text-slate-500">Duration:</span>
                            <div className="flex items-center gap-1.5">
                              <span className="font-semibold text-slate-800">~{duration} d</span>
                              {diff && diff.delta_duration_days !== 0 && (
                                <span
                                  className={`text-[10px] font-bold px-1.5 py-0.2 rounded ${
                                    diff.delta_duration_days > 0
                                      ? 'bg-amber-50 text-amber-800'
                                      : 'bg-emerald-50 text-emerald-800'
                                  }`}
                                >
                                  {diff.delta_duration_days > 0
                                    ? `+${diff.delta_duration_days} d`
                                    : `${diff.delta_duration_days} d`}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex justify-between items-center py-1 border-b border-slate-100">
                            <span className="text-slate-500">GDD Target:</span>
                            <span className="font-semibold text-slate-800">{gdd} GDD</span>
                          </div>
                        </div>

                        {/* Financial Estimates */}
                        <div className="pt-2 border-t border-slate-100 space-y-1.5 text-xs">
                          <div className="text-[10px] font-bold text-slate-400 uppercase">
                            Economic Projections (M3 Engine)
                          </div>

                          <div className="flex justify-between items-center">
                            <span className="text-slate-500">Hypothetical Investment:</span>
                            <div className="text-right">
                              <span className="font-extrabold text-slate-900">
                                ₹{(metrics?.total_expenses || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                          </div>

                          {metrics?.expected_revenue && (
                            <div className="flex justify-between">
                              <span className="text-slate-500">Gross Revenue:</span>
                              <span className="font-bold text-slate-800">
                                ₹{metrics.expected_revenue.toLocaleString('en-IN')}
                              </span>
                            </div>
                          )}

                          {metrics?.net_profit !== undefined && metrics.net_profit !== null && (
                            <div className="flex justify-between items-center bg-slate-50 p-2 rounded-xl mt-1">
                              <span className="font-bold text-slate-700">Net Profit Margin:</span>
                              <span
                                className={`font-extrabold ${
                                  metrics.net_profit >= 0 ? 'text-emerald-700' : 'text-rose-600'
                                }`}
                              >
                                ₹{metrics.net_profit.toLocaleString('en-IN')}
                              </span>
                            </div>
                          )}

                          {metrics?.roi_percentage !== undefined && metrics.roi_percentage !== null && (
                            <div className="flex justify-between text-[11px] pt-1">
                              <span className="text-slate-500">Return on Investment (ROI):</span>
                              <span className="font-extrabold text-emerald-700">
                                {metrics.roi_percentage.toFixed(1)}%
                              </span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="pt-2 border-t border-slate-100 flex gap-2">
                        <button
                          onClick={() => openEditModal(scen)}
                          className="flex-1 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[11px] font-bold transition-colors"
                        >
                          Adjust
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB B: PHENOLOGY & HARVEST TIMELINE COMPARISON MATRIX */}
          {comparisonTab === 'growth' && (
            <div className="space-y-4">
              {loadingGrowthComp ? (
                <div className="py-12 flex flex-col items-center justify-center gap-2 text-slate-400">
                  <Loader2 className="w-8 h-8 animate-spin text-emerald-600" />
                  <span className="text-xs font-semibold">Simulating multi-scenario crop phenology & weather timelines...</span>
                </div>
              ) : growthComparison ? (
                <>
                  <div className="overflow-x-auto pb-2">
                    <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-4 gap-4 min-w-[750px]">
                      {/* Column 1: ACTUAL BASELINE */}
                      <div className="bg-slate-50/80 rounded-2xl border-2 border-slate-300/80 p-4 space-y-4 flex flex-col justify-between">
                        <div>
                          <div className="border-b border-slate-200 pb-2">
                            <span className="px-2 py-0.5 rounded text-[9px] font-extrabold bg-slate-200 text-slate-800 uppercase">
                              Real Baseline
                            </span>
                            <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                              {baseline?.farm_name || 'Primary Farm'}
                            </h4>
                            <p className="text-[10px] text-slate-500">
                              {baseline?.plot_name || 'All Fields'} ({growthComparison.baseline_crop})
                            </p>
                          </div>

                          <div className="space-y-2 text-xs mt-3">
                            <div className="flex justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-500">Active Crop:</span>
                              <span className="font-bold text-slate-900">
                                {growthComparison.baseline_crop}
                              </span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-500">Current Stage:</span>
                              <span className="font-extrabold text-emerald-800">
                                {growthComparison.baseline_stage}
                              </span>
                            </div>

                            <div className="flex justify-between py-1 border-b border-slate-200/60">
                              <span className="text-slate-500">Est. Total Duration:</span>
                              <span className="font-semibold text-slate-800">
                                {growthComparison.baseline_duration_days ? `~${growthComparison.baseline_duration_days} Days` : '—'}
                              </span>
                            </div>

                            {/* Baseline Harvest Window Box */}
                            <div className="p-2.5 rounded-xl bg-slate-100/90 border border-slate-200 space-y-1 mt-2">
                              <span className="text-[9px] font-extrabold text-slate-500 uppercase block">Projected Harvest Date</span>
                              <div className="flex justify-between items-center text-xs">
                                <span className="font-extrabold text-slate-900">
                                  {formatDateStr(growthComparison.baseline_harvest_start)}
                                </span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Columns 2+: SCENARIOS */}
                      {growthComparison.scenario_simulations.map((sim, idx) => {
                        const hComp = growthComparison.harvest_comparison.find((h) => h.scenario_id === sim.scenario_id);

                        return (
                          <div
                            key={sim.scenario_id || idx}
                            className="bg-white rounded-2xl border-2 border-emerald-500/80 p-4 space-y-4 shadow-xs flex flex-col justify-between"
                          >
                            <div>
                              <div className="border-b border-slate-100 pb-2">
                                <span className="px-2 py-0.5 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-800 uppercase">
                                  Alternative {String.fromCharCode(65 + idx)}
                                </span>
                                <h4 className="text-sm font-extrabold text-slate-900 mt-1 truncate" title={sim.scenario_name || ''}>
                                  {sim.scenario_name || `Scenario ${idx + 1}`}
                                </h4>
                                <p className="text-[10px] text-emerald-700 font-semibold">
                                  {sim.crop_type} {sim.crop_variety ? `(${sim.crop_variety})` : ''}
                                </p>
                              </div>

                              <div className="space-y-2 text-xs mt-3">
                                <div className="flex justify-between py-1 border-b border-slate-100">
                                  <span className="text-slate-500">Planting Date:</span>
                                  <span className="font-bold text-slate-900">
                                    {formatDateStr(sim.planting_date)}
                                  </span>
                                </div>

                                <div className="flex justify-between py-1 border-b border-slate-100">
                                  <span className="text-slate-500">Phenology Status:</span>
                                  <span className="font-bold text-emerald-800">
                                    {sim.growth_status.replace(/_/g, ' ')}
                                  </span>
                                </div>

                                <div className="flex justify-between py-1 border-b border-slate-100">
                                  <span className="text-slate-500">Accumulated GDD:</span>
                                  <span className="font-bold text-slate-900">
                                    {sim.thermal_parameters.accumulated_gdd.toFixed(1)} / {sim.thermal_parameters.required_maturity_gdd} GDD
                                  </span>
                                </div>

                                <div className="flex justify-between py-1 border-b border-slate-100">
                                  <span className="text-slate-500">3D Growth Stage:</span>
                                  <span className="font-extrabold text-emerald-800">
                                    {sim.current_growth_stage}
                                  </span>
                                </div>

                                <div className="flex justify-between py-1 border-b border-slate-100">
                                  <span className="text-slate-500">Est. Total Duration:</span>
                                  <span className="font-semibold text-slate-800">
                                    ~{sim.harvest_window.total_crop_duration_days} Days
                                  </span>
                                </div>

                                {/* Harvest Window Box */}
                                <div className="p-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 space-y-1 mt-2">
                                  <span className="text-[9px] font-extrabold text-emerald-800 uppercase block">Optimal Harvest Window</span>
                                  <div className="flex justify-between items-center text-xs">
                                    <span className="font-extrabold text-slate-900">
                                      {formatDateStr(sim.harvest_window.start_date)}
                                    </span>
                                    <span className="text-[10px] font-bold text-emerald-800 bg-emerald-100 px-1.5 py-0.5 rounded border border-emerald-300">
                                      {sim.harvest_window.days_until_harvest} d left
                                    </span>
                                  </div>
                                  <div className="text-[9px] text-slate-500 flex justify-between">
                                    <span>Start: {formatDateStr(sim.harvest_window.start_date)}</span>
                                    <span>End: {formatDateStr(sim.harvest_window.end_date)}</span>
                                  </div>

                                  {hComp && (
                                    <div className="pt-1 border-t border-emerald-200/50 flex justify-between text-[10px]">
                                      <span className="text-slate-500">vs Baseline Harvest:</span>
                                      <span className={`font-bold ${hComp.duration_delta_vs_baseline_days < 0 ? 'text-emerald-700' : 'text-amber-700'}`}>
                                        {hComp.harvest_delta_summary || `${hComp.duration_delta_vs_baseline_days} days`}
                                      </span>
                                    </div>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="pt-2 border-t border-slate-100">
                              <button
                                onClick={() => {
                                  setActiveSimulation(sim);
                                  setPreviewTimelineDay(sim.days_after_planting || 0);
                                  setPreviewStageOverride(null);
                                  setIsSimModalOpen(true);
                                }}
                                className="w-full py-2 px-3 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                              >
                                <Sprout className="w-3.5 h-3.5" />
                                <span>3D Twin & Timeline Preview</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Phenology Comparison Insights Notes */}
                  {growthComparison.transparency_notes && Object.keys(growthComparison.transparency_notes).length > 0 && (
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                      <span className="text-[10px] font-bold text-slate-600 uppercase flex items-center gap-1">
                        <Info className="w-3.5 h-3.5 text-emerald-600" /> Agronomic Timeline Comparison Insights
                      </span>
                      <ul className="list-disc pl-5 space-y-1 text-slate-600 text-[11px]">
                        {Object.entries(growthComparison.transparency_notes).map(([k, v]) => (
                          <li key={k}>
                            <strong>{k.replace(/_/g, ' ')}:</strong> {v}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center text-slate-400 text-xs">
                  No growth comparison data available. Select scenarios above to simulate and compare.
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* 6. PROMINENT MEMBER 2 ML PREDICTIONS STATUS CARD */}
      <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs space-y-4">
        <div className="flex items-center gap-2.5">
          <div className="p-2 rounded-xl bg-violet-50 text-violet-700">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Future Agricultural Machine Learning Integration (Member 2 Allocation)
            </h3>
            <p className="text-[11px] text-slate-500">
              Clean modular API interfaces are ready to ingest trained predictive models upon delivery.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {/* Yield Prediction */}
          <div className="p-3.5 rounded-xl border border-dashed border-violet-200 bg-violet-50/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Crop Yield Model</span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Pending Run
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              Yield prediction unavailable — Member 2 model integration pending. Once trained, will predict exact quintals/acre based on weather, GDD, and soil inputs.
            </p>
          </div>

          {/* Water Requirement */}
          <div className="p-3.5 rounded-xl border border-dashed border-sky-200 bg-sky-50/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Water Demand (ET_c)</span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Pending Run
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              Water requirement prediction unavailable — Member 2 model integration pending. Will compute dynamic season irrigation demand via Penman-Monteith formulas.
            </p>
          </div>

          {/* Crop Risk Prediction */}
          <div className="p-3.5 rounded-xl border border-dashed border-rose-200 bg-rose-50/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Crop Risk Scoring</span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Pending Run
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              Crop risk assessment unavailable — Member 2 model integration pending. Will evaluate thermal shock, drought index, and excess moisture alerts.
            </p>
          </div>

          {/* Crop Recommendation */}
          <div className="p-3.5 rounded-xl border border-dashed border-emerald-200 bg-emerald-50/30 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Crop Recommendation</span>
              <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                Pending Run
              </span>
            </div>
            <p className="text-[10px] text-slate-500 leading-relaxed">
              Smart crop recommendation unavailable — Member 2 model integration pending. Multi-criteria soil & climate recommendation engine will connect here.
            </p>
          </div>
        </div>
      </div>

      {/* 7. TRANSPARENCY & METHODOLOGY NOTES */}
      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 text-xs text-slate-600 space-y-2">
        <div className="font-bold text-slate-800 flex items-center gap-1.5">
          <Info className="w-4 h-4 text-emerald-600" />
          AgriMind AI Modeling Transparency Disclosure
        </div>
        <ul className="list-disc pl-5 space-y-1 text-[11px] text-slate-500">
          <li>
            <strong>Baseline Records:</strong> Loaded directly from your authenticated PostgreSQL database. Creating alternative scenarios does not mutate your farm or field records.
          </li>
          <li>
            <strong>Financial Engine:</strong> Granular economics are computed by Member 3's shared profitability engine (`compute_metrics`). Historical farm costs are proportionally allocated by plot acreage.
          </li>
          <li>
            <strong>Agronomic Phenology:</strong> Crop growth timelines and maturity targets are computed via scientific Growing Degree Days (GDD) thermal accumulation baselines established by ICAR and State Agricultural Universities.
          </li>
          <li>
            <strong>No Fabricated ML:</strong> Predictive machine learning modules (Crop Yield, Water, Risk) are clearly flagged as pending and will be activated once Member 2 deploys trained models.
          </li>
        </ul>
      </div>

      {/* 7b. 3D DIGITAL TWIN & AGRICULTURAL SIMULATION WORKSTATION MODAL */}
      {isSimModalOpen && activeSimulation && (() => {
        const visualCrop: CropType = (
          ['Maize', 'Soybean', 'Rice', 'Wheat', 'Sugarcane', 'Cotton', 'Groundnut', 'Vegetables'].includes(activeSimulation.crop_type)
            ? activeSimulation.crop_type
            : 'Vegetables'
        ) as CropType;
        const effectiveStage: GrowthStage = previewStageOverride || (activeSimulation.visual_3d_stage as GrowthStage) || 'Vegetative';
        const totalDays = activeSimulation.harvest_window?.total_crop_duration_days || 100;
        const currentScrubDay = Math.min(totalDays, Math.max(0, previewTimelineDay));
        const simPlot: Plot = {
          id: `sim-${activeSimulation.scenario_id || 'active'}`,
          farm_id: activeSimulation.farm_id || selectedFarmId,
          name: activeSimulation.scenario_name || 'Simulated Field',
          area_acres: 5.0,
          crop_type: visualCrop,
          growth_stage: effectiveStage,
          soil_type: 'Black Cotton Soil',
          irrigation_type:
            (activeSimulation.thermal_parameters.water_stress_factor ?? 1.0) > 1.0
              ? 'Drip Irrigation'
              : 'Rainfed',
          status: 'active',
        };

        return (
          <div className="fixed inset-0 z-50 bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
            <div className="bg-white rounded-3xl border border-slate-200 shadow-2xl max-w-5xl w-full flex flex-col max-h-[94vh] overflow-hidden my-auto">
              {/* Modal Header */}
              <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-gradient-to-r from-emerald-50/50 via-white to-slate-50">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded-full border border-emerald-200">
                      Member 1 Digital Twin Engine
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                      {activeSimulation.growth_status.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-black text-slate-900 mt-1 flex items-center gap-2">
                    <Sprout className="w-5 h-5 text-emerald-600" />
                    {activeSimulation.scenario_name || 'Simulated Scenario'}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Crop: <strong className="text-slate-800">{activeSimulation.crop_type}</strong> | Sowing: <strong className="text-slate-800">{formatDateStr(activeSimulation.planting_date)}</strong> | Est. Cycle: <strong className="text-slate-800">~{totalDays} Days</strong>
                  </p>
                </div>

                <button
                  onClick={() => setIsSimModalOpen(false)}
                  className="p-2 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Modal Navigation Tabs */}
              <div className="px-5 border-b border-slate-100 bg-slate-50 flex items-center gap-2 overflow-x-auto">
                <button
                  onClick={() => setSimModalTab('3d')}
                  className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    simModalTab === '3d'
                      ? 'border-emerald-600 text-emerald-800 bg-white shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Eye className="w-3.5 h-3.5" />
                  3D Farm Digital Twin & Scrubber
                </button>
                <button
                  onClick={() => setSimModalTab('timeline')}
                  className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    simModalTab === 'timeline'
                      ? 'border-emerald-600 text-emerald-800 bg-white shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Calendar className="w-3.5 h-3.5" />
                  Phenological Milestones Timeline ({activeSimulation.timeline_milestones.length})
                </button>
                <button
                  onClick={() => setSimModalTab('weather')}
                  className={`py-3 px-3 text-xs font-bold border-b-2 flex items-center gap-1.5 transition-all whitespace-nowrap ${
                    simModalTab === 'weather'
                      ? 'border-emerald-600 text-emerald-800 bg-white shadow-2xs'
                      : 'border-transparent text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CloudSun className="w-3.5 h-3.5" />
                  Thermal & Weather Agronomics
                </button>
              </div>

              {/* Modal Content Scroll Area */}
              <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
                {/* TAB 1: 3D DIGITAL TWIN & INTERACTIVE SCRUBBER */}
                {simModalTab === '3d' && (
                  <div className="space-y-4">
                    {/* 3D Viewport with Three.js */}
                    <div className="relative w-full h-[360px] sm:h-[420px] rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 shadow-inner">
                      <FarmScene
                        plots={[simPlot]}
                        selectedPlotId={simPlot.id}
                        onSelectPlot={() => {}}
                        farmName={activeSimulation.scenario_name || 'Simulated Farm'}
                        timelineStageOverride={effectiveStage}
                        weather={farmWeather}
                      />

                      {/* HUD Top Left: Stage & Progress */}
                      <div className="absolute top-3 left-3 bg-slate-900/85 backdrop-blur-md border border-slate-700/70 rounded-xl p-3 text-white pointer-events-none shadow-lg max-w-xs space-y-1">
                        <div className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                          <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-400">
                            Phenological Stage
                          </span>
                        </div>
                        <div className="text-sm font-black text-white">
                          {effectiveStage}
                        </div>
                        <div className="text-[11px] text-slate-300">
                          Day <strong>{currentScrubDay}</strong> of ~{totalDays} ({((currentScrubDay / (totalDays || 1)) * 100).toFixed(0)}%)
                        </div>
                        <div className="text-[10px] text-slate-400">
                          Accumulated: <strong>{activeSimulation.thermal_parameters.accumulated_gdd.toFixed(1)}</strong> / {activeSimulation.thermal_parameters.required_maturity_gdd} GDD
                        </div>
                      </div>

                      {/* HUD Top Right: Atmospheric Telemetry */}
                      <div className="absolute top-3 right-3 bg-slate-900/85 backdrop-blur-md border border-slate-700/70 rounded-xl p-3 text-white pointer-events-none shadow-lg text-right max-w-xs space-y-1">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-sky-400 block">
                          Atmospheric Telemetry
                        </span>
                        <div className="text-xs font-bold text-white flex items-center justify-end gap-1">
                          <Thermometer className="w-3.5 h-3.5 text-amber-400" />
                          <span>{activeSimulation.weather_summary.temperature.toFixed(1)}°C ({activeSimulation.weather_summary.condition})</span>
                        </div>
                        <div className="text-[10px] text-slate-300">
                          Data Source: {activeSimulation.weather_summary.data_source}
                        </div>
                        <div className="text-[9px] text-emerald-300">
                          Coverage: {activeSimulation.weather_coverage.projection_method || 'Multi-tier Open-Meteo'}
                        </div>
                      </div>

                      {/* 3D Asset Attribution Badge */}
                      <div className="absolute bottom-3 left-3 bg-slate-900/75 backdrop-blur-xs border border-slate-800 rounded-lg px-2 py-1 text-[9px] text-slate-400 pointer-events-none">
                        Model: <strong className="text-white">{visualCrop}</strong> ({visualCrop !== activeSimulation.crop_type ? 'Horticultural fallback' : 'Native 3D model'})
                      </div>
                    </div>

                    {/* Scrubber Controls */}
                    <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <Clock className="w-4 h-4 text-emerald-600" />
                          <span className="text-xs font-extrabold text-slate-900">
                            Phenological Scrubber Timeline
                          </span>
                          <span className="text-[11px] font-bold text-emerald-800 bg-emerald-100/70 px-2 py-0.5 rounded-full border border-emerald-200">
                            Day {currentScrubDay} / {totalDays}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[10px] text-slate-500 font-semibold mr-1">Crop Milestones:</span>
                          {activeSimulation?.timeline_milestones && activeSimulation.timeline_milestones.length > 0 ? (
                            activeSimulation.timeline_milestones.map((m) => {
                              const isSelected = effectiveStage === m.visual_stage;
                              const targetDay = m.start_day ?? 0;
                              return (
                                <button
                                  key={`${m.stage_index}-${m.stage_name}`}
                                  onClick={() => {
                                    setPreviewStageOverride(m.visual_stage as GrowthStage);
                                    setPreviewTimelineDay(targetDay);
                                  }}
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                                    isSelected
                                      ? 'bg-emerald-600 text-white shadow-sm'
                                      : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                  }`}
                                  title={`Day ${m.start_day ?? 0} – ${m.end_day ?? totalDays}: ${m.stage_name}`}
                                >
                                  {m.visual_stage} (D{m.start_day ?? 0})
                                </button>
                              );
                            })
                          ) : (
                            (['Seedling', 'Vegetative', 'Flowering', 'Maturity', 'Harvested'] as GrowthStage[]).map((stg) => (
                              <button
                                key={stg}
                                onClick={() => setPreviewStageOverride(stg)}
                                className={`px-2 py-0.5 rounded text-[10px] font-bold transition-colors ${
                                  effectiveStage === stg
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-100'
                                }`}
                              >
                                {stg}
                              </button>
                            ))
                          )}
                          <button
                            onClick={() => {
                              setPreviewStageOverride(null);
                              setPreviewTimelineDay(activeSimulation.days_after_planting || 0);
                            }}
                            className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-200 hover:bg-slate-300 text-slate-800 transition-colors flex items-center gap-1 ml-1"
                            title="Reset to current simulation day"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            Reset
                          </button>
                        </div>
                      </div>

                      {/* Range Slider */}
                      <div className="space-y-1">
                        <input
                          type="range"
                          min={0}
                          max={totalDays}
                          value={currentScrubDay}
                          onChange={(e) => handleScrubDay(Number(e.target.value))}
                          className="w-full h-2 bg-slate-200 rounded-lg appearance-none cursor-pointer accent-emerald-600"
                        />
                        <div className="flex justify-between text-[9px] text-slate-400 font-medium">
                          <span>Sowing (Day 0)</span>
                          <span>Emergence (~Day {Math.round(totalDays * 0.08)})</span>
                          <span>Flowering (~Day {Math.round(totalDays * 0.65)})</span>
                          <span>Physiological Maturity (~Day {Math.round(totalDays * 0.9)})</span>
                          <span>Harvest (~Day {totalDays})</span>
                        </div>
                      </div>
                    </div>

                    {/* Harvest Window Analytics Card */}
                    <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-50/80 via-teal-50/40 to-slate-50 border border-emerald-200/80 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5" /> Harvest Window Projection
                        </span>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-300">
                          Status: {activeSimulation.harvest_window.harvest_readiness.replace(/_/g, ' ')}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="bg-white p-2.5 rounded-xl border border-emerald-200/60 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">Harvest Start Date</span>
                          <span className="font-extrabold text-slate-900 text-sm">
                            {formatDateStr(activeSimulation.harvest_window.start_date)}
                          </span>
                        </div>

                        <div className="bg-emerald-600 p-2.5 rounded-xl text-white shadow-2xs">
                          <span className="text-[10px] text-emerald-100 block font-semibold">Harvest Window End</span>
                          <span className="font-extrabold text-white text-sm">
                            {formatDateStr(activeSimulation.harvest_window.end_date)}
                          </span>
                        </div>

                        <div className="bg-white p-2.5 rounded-xl border border-emerald-200/60 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">Total Crop Duration</span>
                          <span className="font-extrabold text-slate-900 text-sm">
                            ~{activeSimulation.harvest_window.total_crop_duration_days} Days
                          </span>
                        </div>

                        <div className="bg-white p-2.5 rounded-xl border border-emerald-200/60 shadow-2xs">
                          <span className="text-[10px] text-slate-400 block font-semibold">Days to Harvest</span>
                          <span className="font-black text-emerald-800 text-sm">
                            {activeSimulation.harvest_window.days_until_harvest} Days
                          </span>
                        </div>
                      </div>

                      {activeSimulation.stage_description && (
                        <div className="pt-2 border-t border-emerald-200/50">
                          <span className="text-[10px] font-bold text-slate-600 uppercase block mb-1">Current Phenology Focus:</span>
                          <p className="text-[11px] text-slate-600">{activeSimulation.stage_description}</p>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {/* TAB 2: PHENOLOGICAL MILESTONES TIMELINE */}
                {simModalTab === 'timeline' && (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-1">
                      <span className="text-xs font-bold text-slate-700">
                        Developmental Sequence ({activeSimulation.timeline_milestones.length} Phenological Stages)
                      </span>
                      <span className="text-[11px] text-slate-500">
                        Target: <strong>{activeSimulation.thermal_parameters.required_maturity_gdd} °C·days</strong>
                      </span>
                    </div>

                    <div className="space-y-3">
                      {activeSimulation.timeline_milestones.map((m, idx) => {
                        const isCurrent = m.visual_stage === activeSimulation.visual_3d_stage;
                        const tierColors: Record<string, string> = {
                          HISTORICAL_OBSERVED: 'bg-emerald-50 text-emerald-800 border-emerald-200',
                          LIVE_OBSERVED: 'bg-teal-50 text-teal-800 border-teal-200',
                          ATMOSPHERIC_FORECAST: 'bg-sky-50 text-sky-800 border-sky-200',
                          CLIMATOLOGICAL_PROJECTION: 'bg-amber-50 text-amber-800 border-amber-200',
                        };
                        const tierLabels: Record<string, string> = {
                          HISTORICAL_OBSERVED: 'Historical Open-Meteo',
                          LIVE_OBSERVED: 'Live Observation',
                          ATMOSPHERIC_FORECAST: '7-Day NWP Forecast',
                          CLIMATOLOGICAL_PROJECTION: 'Regional Climatology',
                        };

                        return (
                          <div
                            key={m.stage_index}
                            className={`p-4 rounded-2xl border transition-all ${
                              isCurrent
                                ? 'border-emerald-500 bg-emerald-50/30 shadow-xs'
                                : 'border-slate-200 bg-white hover:border-slate-300'
                            }`}
                          >
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-2">
                              <div className="flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-slate-100 text-slate-800 text-xs font-extrabold flex items-center justify-center">
                                  {idx + 1}
                                </span>
                                <div>
                                  <h4 className="text-sm font-extrabold text-slate-900 flex items-center gap-2">
                                    {m.stage_name}
                                    {isCurrent && (
                                      <span className="text-[9px] font-bold px-2 py-0.2 rounded-full bg-emerald-600 text-white uppercase">
                                        Current Active Stage
                                      </span>
                                    )}
                                  </h4>
                                  <span className="text-[10px] text-slate-500">
                                    Duration: ~{m.duration_days} days
                                  </span>
                                </div>
                              </div>

                              <div className="flex items-center gap-2">
                                <span
                                  className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                                    tierColors[m.timing_tier] || 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {tierLabels[m.timing_tier] || m.timing_tier}
                                </span>
                                <span className="text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-lg">
                                  {m.gdd_min} – {m.gdd_max} GDD
                                </span>
                              </div>
                            </div>

                            <div className="pt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                              <div>
                                <span className="text-[10px] text-slate-400 font-semibold block">Calendar Projection</span>
                                <span className="font-semibold text-slate-800">
                                  {formatDateStr(m.estimated_start_date)} to {formatDateStr(m.estimated_end_date)}
                                </span>
                              </div>

                              {m.agronomic_focus && (
                                <div>
                                  <span className="text-[10px] text-emerald-700 font-bold block flex items-center gap-1">
                                    <ShieldAlert className="w-3 h-3 text-emerald-600" /> Agronomic Management
                                  </span>
                                  <span className="text-[11px] text-slate-600 font-medium">
                                    {m.agronomic_focus}
                                  </span>
                                </div>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* TAB 3: THERMAL & WEATHER AGRONOMICS */}
                {simModalTab === 'weather' && (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {/* Crop Agronomic Specifications */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <Sprout className="w-4 h-4 text-emerald-600" />
                          Crop Thermal Specifications
                        </h4>
                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Base Temperature (T_base):</span>
                            <span className="font-bold text-slate-900">{activeSimulation.thermal_parameters.base_temperature_c}°C</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Upper Threshold (T_upper):</span>
                            <span className="font-bold text-slate-900">{activeSimulation.thermal_parameters.upper_temperature_c}°C</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Target GDD for Maturity:</span>
                            <span className="font-bold text-emerald-800">{activeSimulation.thermal_parameters.required_maturity_gdd} °C·days</span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Average Daily GDD Rate:</span>
                            <span className="font-semibold text-slate-800">
                              {activeSimulation.thermal_parameters.daily_gdd_rate.toFixed(1)} GDD / day
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Field Environmental Profile (Decoupled from Thermal GDD) */}
                      <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                        <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                          <Sliders className="w-4 h-4 text-emerald-600" />
                          Field Conditions (Decoupled from GDD)
                        </h4>
                        <div className="space-y-2 text-xs">
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Irrigation Setup:</span>
                            <span className="font-bold text-slate-900">
                              {formIrrigation || 'Drip Irrigation'}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Soil Classification:</span>
                            <span className="font-bold text-slate-900">
                              {formSoil || 'Medium Black Clay Loam'}
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Water Deficit Model:</span>
                            <span className="font-semibold text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded text-[10px]">
                              Unavailable (Pending Member 2 ML)
                            </span>
                          </div>
                          <div className="flex justify-between py-1 border-b border-slate-200/60">
                            <span className="text-slate-500">Thermal Phenology Clock:</span>
                            <span className="font-bold text-emerald-800">
                              Pure Thermal GDD (Independent)
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Weather Synthesis Breakdown */}
                    <div className="p-4 rounded-2xl bg-white border border-slate-200 space-y-3">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-800 flex items-center gap-1.5">
                        <CloudSun className="w-4 h-4 text-sky-600" />
                        Multi-Tier Weather Synthesis (Open-Meteo Integration)
                      </h4>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] text-slate-400 block font-semibold">Weather Source</span>
                          <span className="font-bold text-slate-900">
                            {activeSimulation.weather_summary.data_source}
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] text-slate-400 block font-semibold">Archive Historical Days</span>
                          <span className="font-bold text-slate-900">
                            {activeSimulation.weather_coverage.historical_days ?? 0} Days
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] text-slate-400 block font-semibold">NWP Forecast Days</span>
                          <span className="font-bold text-slate-900">
                            {activeSimulation.weather_coverage.forecast_days ?? 0} Days
                          </span>
                        </div>
                        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                          <span className="text-[10px] text-slate-400 block font-semibold">Projection Method</span>
                          <span className="font-bold text-slate-900">
                            {activeSimulation.weather_coverage.projection_method || 'Regional Climatology'}
                          </span>
                        </div>
                      </div>

                      {activeSimulation.weather_coverage.fallback_reason && (
                        <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
                          <span>{activeSimulation.weather_coverage.fallback_reason}</span>
                        </div>
                      )}
                    </div>

                    {/* Member 2 Future ML Integration Indicator */}
                    <div className="p-4 rounded-2xl bg-violet-50/40 border border-dashed border-violet-200 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-violet-900 flex items-center gap-1.5">
                          <Sparkles className="w-4 h-4 text-violet-600" />
                          Machine Learning Predictive Modules (Member 2 Allocation)
                        </span>
                        <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Pending Deployment
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 leading-relaxed">
                        The GDD and Open-Meteo telemetry generated by this engine will directly feed Member 2's Yield Prediction, ET_c Water Requirements, and Crop Risk models once they are trained and deployed to the API.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* 8. MODAL: CREATE / EDIT ALTERNATIVE SCENARIO */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-2xl w-full p-6 space-y-5 my-8">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-extrabold text-slate-900">{modalTitle}</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure hypothetical farming decisions. Original farm records will not be altered.
                </p>
              </div>
              <button
                onClick={() => setIsModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveScenario} className="space-y-4 text-xs">
              {/* Scenario Name & Description */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Scenario Label *</label>
                  <input
                    type="text"
                    required
                    value={formName}
                    onChange={(e) => setFormName(e.target.value)}
                    placeholder="e.g. Switch to Soybean JS-335 with Drip"
                    className="w-full p-2 border border-slate-300 rounded-xl font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Description / Notes</label>
                  <input
                    type="text"
                    value={formDesc}
                    onChange={(e) => setFormDesc(e.target.value)}
                    placeholder="Optional agronomic hypothesis notes"
                    className="w-full p-2 border border-slate-300 rounded-xl font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Crop & Variety Selection */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Alternative Crop *</label>
                  <select
                    value={formCrop}
                    onChange={(e) => handleCropChange(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-semibold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  >
                    {CROP_OPTIONS.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Crop Variety</label>
                  <input
                    type="text"
                    value={formVariety}
                    onChange={(e) => setFormVariety(e.target.value)}
                    placeholder="e.g. JS-335, Pioneer 3396"
                    className="w-full p-2 border border-slate-300 rounded-xl font-medium bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Cultivated Area (Acres) *</label>
                  <input
                    type="number"
                    step="0.1"
                    min="0.1"
                    max="10000"
                    required
                    value={formArea}
                    onChange={(e) => setFormArea(Number(e.target.value))}
                    className="w-full p-2 border border-slate-300 rounded-xl font-bold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Agronomic Decisions: Planting Date, Irrigation, Soil */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Hypothetical Planting Date</label>
                  <input
                    type="date"
                    value={formPlantingDate}
                    onChange={(e) => setFormPlantingDate(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-medium focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Irrigation Method</label>
                  <select
                    value={formIrrigation}
                    onChange={(e) => setFormIrrigation(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-semibold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  >
                    {IRRIGATION_OPTIONS.map((i) => (
                      <option key={i} value={i}>
                        {i}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Soil Type</label>
                  <select
                    value={formSoil}
                    onChange={(e) => setFormSoil(e.target.value)}
                    className="w-full p-2 border border-slate-300 rounded-xl font-semibold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                  >
                    {SOIL_OPTIONS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Stage 2 Ad-hoc Simulation Test Preview */}
              <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-extrabold text-slate-800 block text-xs flex items-center gap-1.5">
                      <Sprout className="w-3.5 h-3.5 text-emerald-600" />
                      Preview Agricultural Phenology & Harvest Timeline
                    </span>
                    <span className="text-[10px] text-slate-500">
                      Run non-destructive GDD simulation with current inputs before saving.
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handleTestAdhocSimulation}
                    disabled={runningAdhocSim}
                    className="py-1.5 px-3 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 rounded-xl text-xs font-bold transition-colors border border-emerald-300 flex items-center gap-1.5 shrink-0"
                  >
                    {runningAdhocSim ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-700" />
                        <span>Simulating Phenology...</span>
                      </>
                    ) : (
                      <>
                        <Sprout className="w-3.5 h-3.5 text-emerald-700" />
                        <span>Test Growth Simulation</span>
                      </>
                    )}
                  </button>
                </div>

                {adhocSimulation && (
                  <div className="p-3 rounded-xl bg-white border border-emerald-200/80 shadow-2xs space-y-2 text-xs">
                    <div className="flex items-center justify-between border-b border-emerald-100 pb-2">
                      <span className="font-bold text-emerald-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        Status: {adhocSimulation.growth_status.replace(/_/g, ' ')}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-900 border border-emerald-200">
                        Target: {adhocSimulation.thermal_parameters.required_maturity_gdd} GDD
                      </span>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                      <div>
                        <span className="text-slate-400 block text-[10px]">Est. Duration:</span>
                        <span className="font-bold text-slate-800">~{adhocSimulation.harvest_window.total_crop_duration_days} Days</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Harvest Window:</span>
                        <span className="font-bold text-slate-800">
                          {formatDateStr(adhocSimulation.harvest_window.start_date)}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Days to Harvest:</span>
                        <span className="font-black text-emerald-800">
                          {adhocSimulation.harvest_window.days_until_harvest} Days
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px]">Weather Source:</span>
                        <span className="font-semibold text-slate-700">
                          {adhocSimulation.weather_summary.data_source}
                        </span>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setActiveSimulation(adhocSimulation);
                        setPreviewTimelineDay(adhocSimulation.days_after_planting || 0);
                        setPreviewStageOverride(null);
                        setIsSimModalOpen(true);
                      }}
                      className="w-full py-1.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 shadow-2xs"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Open in 3D Digital Twin Workstation</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Financial Inputs (Granular Breakdown) */}
              <div className="space-y-3 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <div>
                    <h4 className="font-extrabold text-slate-900">Cultivation Financial Assumptions</h4>
                    <p className="text-[10px] text-slate-500">
                      Calculates operating expenses, revenue, net margins, and ROI using Member 3's engine.
                    </p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleResetToBaseline}
                      className="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-[10px] font-bold transition-colors flex items-center gap-1"
                      title="Reset parameters to match current farm baseline"
                    >
                      <RotateCcw className="w-3 h-3" /> Reset to Baseline
                    </button>
                    <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg text-[10px] font-bold">
                      <button
                        type="button"
                        onClick={() => setFormIsCostPerAcre(true)}
                        className={`px-2 py-0.5 rounded ${formIsCostPerAcre ? 'bg-white shadow-xs text-emerald-800' : 'text-slate-500'}`}
                      >
                        Per Acre
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormIsCostPerAcre(false)}
                        className={`px-2 py-0.5 rounded ${!formIsCostPerAcre ? 'bg-white shadow-xs text-emerald-800' : 'text-slate-500'}`}
                      >
                        Total Field
                      </button>
                    </div>
                  </div>
                </div>

                {/* 7 Cost Categories Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-slate-50 p-3 rounded-xl border border-slate-200">
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Seed Cost (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.seed_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, seed_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Fertilizer (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.fertilizer_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, fertilizer_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Pesticides (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.pesticide_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, pesticide_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Labour (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.labour_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, labour_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Irrigation Power (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.irrigation_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, irrigation_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Machinery/Diesel (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.machinery_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, machinery_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-slate-500 font-semibold block mb-0.5">Other / Freight (₹)</label>
                    <input
                      type="number"
                      min="0"
                      value={formCosts.other_cost}
                      onChange={(e) => setFormCosts({ ...formCosts, other_cost: Number(e.target.value) })}
                      className="w-full p-1.5 border border-slate-300 rounded-lg text-xs font-bold bg-white"
                    />
                  </div>
                  <div className="flex flex-col justify-end">
                    <span className="text-[10px] text-slate-500 font-semibold">Total Cultivation Cost:</span>
                    <span className="text-sm font-extrabold text-emerald-800">
                      ₹{formTotalCosts.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>

                {/* Production Yield and Selling Price */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="font-bold text-slate-700 block mb-0.5">
                      Expected Production Yield (Quintals/Acre)
                    </label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      value={formYield}
                      onChange={(e) => setFormYield(Number(e.target.value))}
                      className="w-full p-2 border border-slate-300 rounded-xl font-bold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                    <span className="text-[9px] text-slate-400">Pre-filled with MSP/ICAR benchmark</span>
                  </div>

                  <div>
                    <label className="font-bold text-slate-700 block mb-0.5">
                      Expected Farmgate Selling Price (₹/Quintal)
                    </label>
                    <input
                      type="number"
                      min="0"
                      value={formPrice}
                      onChange={(e) => setFormPrice(Number(e.target.value))}
                      className="w-full p-2 border border-slate-300 rounded-xl font-bold bg-white focus:ring-1 focus:ring-emerald-500 focus:outline-none"
                    />
                    <span className="text-[9px] text-slate-400">Aligned with current APMC mandi modal rates</span>
                  </div>
                </div>
              </div>

              {/* Form Action Buttons */}
              <div className="flex items-center justify-end gap-2.5 pt-4 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 border border-slate-300 rounded-xl text-slate-700 font-bold hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formSaving}
                  className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold transition-colors shadow-xs flex items-center gap-1.5"
                >
                  {formSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {editingScenarioId ? 'Update Scenario' : 'Save Alternative Scenario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

