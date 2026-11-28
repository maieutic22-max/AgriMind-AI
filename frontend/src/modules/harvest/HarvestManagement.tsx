import React, { useState, useEffect, useMemo } from 'react';
import {
  PackageCheck,
  Warehouse,
  Truck,
  AlertTriangle,
  TrendingUp,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  RefreshCw,
  Scale,
  Calendar,
  Layers,
  Thermometer,
  Droplets,
  ArrowRight,
  Sparkles,
  Info,
} from 'lucide-react';
import {
  HarvestBatch,
  HarvestBatchCreatePayload,
  ProcessingRecord,
  ProcessingCreatePayload,
  StorageRecord,
  StorageCreatePayload,
  CropMovementRecord,
  MovementCreatePayload,
  PostHarvestLoss,
  LossCreatePayload,
  HarvestDashboardSummary,
  HarvestReportResponse,
} from '../../types/harvest';
import { harvestApi } from '../../services/harvestApi';

export const HarvestManagement: React.FC = () => {
  // Navigation active tab
  const [activeTab, setActiveTab] = useState<
    'batches' | 'processing' | 'storage' | 'movements' | 'losses' | 'reports'
  >('batches');

  // Core Data States
  const [dashboard, setDashboard] = useState<HarvestDashboardSummary | null>(null);
  const [batches, setBatches] = useState<HarvestBatch[]>([]);
  const [processings, setProcessings] = useState<ProcessingRecord[]>([]);
  const [storages, setStorages] = useState<StorageRecord[]>([]);
  const [movements, setMovements] = useState<CropMovementRecord[]>([]);
  const [losses, setLosses] = useState<PostHarvestLoss[]>([]);
  const [report, setReport] = useState<HarvestReportResponse | null>(null);

  // Loading & Feedback
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Filters
  const [batchSearch, setBatchSearch] = useState<string>('');
  const [cropFilter, setCropFilter] = useState<string>('ALL');
  const [gradeFilter, setGradeFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [lossStageFilter, setLossStageFilter] = useState<string>('ALL');

  // Modals
  const [showAddBatchModal, setShowAddBatchModal] = useState<boolean>(false);
  const [showAddProcessingModal, setShowAddProcessingModal] = useState<boolean>(false);
  const [showAddStorageModal, setShowAddStorageModal] = useState<boolean>(false);
  const [showDispatchModal, setShowDispatchModal] = useState<boolean>(false);
  const [targetStorageForDispatch, setTargetStorageForDispatch] = useState<StorageRecord | null>(null);
  const [showAddMovementModal, setShowAddMovementModal] = useState<boolean>(false);
  const [showAddLossModal, setShowAddLossModal] = useState<boolean>(false);

  // Form States
  const [batchForm, setBatchForm] = useState<HarvestBatchCreatePayload>({
    crop_name: 'Maize',
    crop_variety: '',
    field_plot: 'North Plot - 3.0 ac',
    harvest_date: new Date().toISOString().split('T')[0],
    expected_quantity: 50.0,
    actual_quantity: 52.0,
    unit: 'Quintals',
    quality_rating: 'Excellent',
    grade: 'Grade A',
    moisture_content: 12.0,
    status: 'HARVESTED',
    notes: '',
  });

  const [processingForm, setProcessingForm] = useState<ProcessingCreatePayload>({
    batch_id: '',
    activity_type: 'CLEANING',
    activity_date: new Date().toISOString().split('T')[0],
    input_quantity: 50.0,
    output_quantity: 48.5,
    waste_quantity: 1.5,
    packaging_type: 'Jute Bags 50kg',
    units_packed: 97,
    operator_name: '',
    notes: '',
  });

  const [storageForm, setStorageForm] = useState<StorageCreatePayload>({
    batch_id: '',
    facility_name: 'On-Farm Aerated Silo 1',
    facility_type: 'SILO',
    storage_location: 'Bin B-01',
    stored_quantity: 45.0,
    storage_date: new Date().toISOString().split('T')[0],
    temperature_c: 19.0,
    humidity_pct: 58.0,
    notes: '',
  });

  const [dispatchForm, setDispatchForm] = useState<{ quantity: number; notes: string }>({
    quantity: 10.0,
    notes: 'Dispatched for commercial mandi auction',
  });

  const [movementForm, setMovementForm] = useState<MovementCreatePayload>({
    batch_id: '',
    movement_type: 'TRANSFER',
    movement_date: new Date().toISOString().split('T')[0],
    source_location: 'Farm Holding Yard',
    destination_location: 'On-Farm Silo 1',
    quantity: 45.0,
    unit: 'Quintals',
    vehicle_transport_id: 'Tractor Trolley MH-15-4021',
    transporter_contact: 'Farm Team',
    notes: '',
  });

  const [lossForm, setLossForm] = useState<LossCreatePayload>({
    batch_id: '',
    loss_stage: 'HARVESTING',
    loss_quantity: 1.0,
    unit: 'Quintals',
    loss_reason: 'Mechanical shattering during combine cutting',
    recorded_date: new Date().toISOString().split('T')[0],
    preventive_measure: 'Adjusted combine reel speed',
  });

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const loadAllData = async () => {
    setRefreshing(true);
    try {
      const [dashData, bData, pData, sData, mData, lData, repData] = await Promise.all([
        harvestApi.getDashboard(),
        harvestApi.listBatches(),
        harvestApi.listProcessings(),
        harvestApi.listStorages(),
        harvestApi.listMovements(),
        harvestApi.listLosses(),
        harvestApi.getReports(),
      ]);
      setDashboard(dashData);
      setBatches(bData);
      setProcessings(pData);
      setStorages(sData);
      setMovements(mData);
      setLosses(lData);
      setReport(repData);

      // Pre-populate batch selections for modals if available
      if (bData.length > 0) {
        setProcessingForm((prev) => ({ ...prev, batch_id: prev.batch_id || bData[0].id }));
        setStorageForm((prev) => ({ ...prev, batch_id: prev.batch_id || bData[0].id }));
        setMovementForm((prev) => ({ ...prev, batch_id: prev.batch_id || bData[0].id }));
        setLossForm((prev) => ({ ...prev, batch_id: prev.batch_id || bData[0].id }));
      }
    } catch {
      showToast('Error syncing harvest records from server. Fallback loaded.');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Filtered Batches
  const filteredBatches = useMemo(() => {
    return batches.filter((b) => {
      const matchesCrop = cropFilter === 'ALL' || b.crop_name.toLowerCase() === cropFilter.toLowerCase();
      const matchesGrade = gradeFilter === 'ALL' || b.grade === gradeFilter;
      const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
      const s = batchSearch.toLowerCase().trim();
      const matchesSearch =
        !s ||
        b.lot_code.toLowerCase().includes(s) ||
        b.crop_name.toLowerCase().includes(s) ||
        b.crop_variety.toLowerCase().includes(s) ||
        b.field_plot.toLowerCase().includes(s);

      return matchesCrop && matchesGrade && matchesStatus && matchesSearch;
    });
  }, [batches, cropFilter, gradeFilter, statusFilter, batchSearch]);

  // Filtered Losses
  const filteredLosses = useMemo(() => {
    return losses.filter((l) => {
      return lossStageFilter === 'ALL' || l.loss_stage === lossStageFilter;
    });
  }, [losses, lossStageFilter]);

  // Handlers for Modals
  const handleCreateBatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!batchForm.crop_name || !batchForm.crop_variety || !batchForm.field_plot) {
      showToast('Please fill in crop name, variety, and field plot.');
      return;
    }
    try {
      const res = await harvestApi.createBatch(batchForm);
      setShowAddBatchModal(false);
      showToast(`Harvest Batch ${res.lot_code} registered successfully!`);
      loadAllData();
      // Reset
      setBatchForm({
        crop_name: 'Maize',
        crop_variety: '',
        field_plot: 'North Plot - 3.0 ac',
        harvest_date: new Date().toISOString().split('T')[0],
        expected_quantity: 50.0,
        actual_quantity: 52.0,
        unit: 'Quintals',
        quality_rating: 'Excellent',
        grade: 'Grade A',
        moisture_content: 12.0,
        status: 'HARVESTED',
        notes: '',
      });
    } catch {
      showToast('Failed to create harvest batch.');
    }
  };

  const handleCreateProcessing = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!processingForm.batch_id || !processingForm.operator_name) {
      showToast('Please select a batch and specify the operator name.');
      return;
    }
    try {
      await harvestApi.createProcessing(processingForm);
      setShowAddProcessingModal(false);
      showToast(`Processing activity (${processingForm.activity_type}) recorded!`);
      loadAllData();
    } catch {
      showToast('Failed to record processing activity.');
    }
  };

  const handleCreateStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!storageForm.batch_id || !storageForm.facility_name || !storageForm.storage_location) {
      showToast('Please fill in facility name and storage location bin.');
      return;
    }
    try {
      await harvestApi.createStorage(storageForm);
      setShowAddStorageModal(false);
      showToast(`Batch moved to storage: ${storageForm.facility_name}!`);
      loadAllData();
    } catch {
      showToast('Failed to store batch.');
    }
  };

  const handleDispatchStorage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetStorageForDispatch) return;
    if (dispatchForm.quantity <= 0 || dispatchForm.quantity > targetStorageForDispatch.current_quantity) {
      showToast(`Quantity must be between 0.1 and ${targetStorageForDispatch.current_quantity} qtl.`);
      return;
    }
    try {
      await harvestApi.dispatchStorage(targetStorageForDispatch.id, {
        dispatched_quantity: dispatchForm.quantity,
        notes: dispatchForm.notes,
      });
      setShowDispatchModal(false);
      setTargetStorageForDispatch(null);
      showToast(`Dispatched ${dispatchForm.quantity} qtl from storage!`);
      loadAllData();
    } catch {
      showToast('Failed to dispatch from storage.');
    }
  };

  const handleCreateMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movementForm.batch_id || !movementForm.source_location || !movementForm.destination_location) {
      showToast('Please specify source and destination locations.');
      return;
    }
    try {
      await harvestApi.createMovement(movementForm);
      setShowAddMovementModal(false);
      showToast(`Crop movement logged: ${movementForm.movement_type}!`);
      loadAllData();
    } catch {
      showToast('Failed to log crop movement.');
    }
  };

  const handleRecordLoss = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lossForm.batch_id || !lossForm.loss_reason || lossForm.loss_quantity <= 0) {
      showToast('Please enter a valid loss quantity and root cause reason.');
      return;
    }
    try {
      await harvestApi.recordLoss(lossForm);
      setShowAddLossModal(false);
      showToast('Post-harvest loss incident logged.');
      loadAllData();
    } catch {
      showToast('Failed to record loss.');
    }
  };

  return (
    <div className="space-y-6">
      {/* Toast Notification */}
      {notification && (
        <div className="fixed top-5 right-5 z-50 bg-[#1e3220] text-emerald-100 border border-emerald-500/40 px-4 py-2.5 rounded-xl shadow-lg flex items-center gap-2 text-xs animate-in fade-in slide-in-from-top duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400" />
          <span>{notification}</span>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-[#1e3220] via-[#243e26] to-[#2d4d31] rounded-2xl p-6 md:p-8 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 flex items-center gap-1">
              <Sparkles className="w-3 h-3" /> Member 3 · Farm Operations
            </span>
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/30">
              Kharif & Rabi Harvest 2026
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Harvest & Post-Harvest Management
          </h1>
          <p className="text-emerald-100/80 text-xs md:text-sm mt-1 max-w-2xl leading-relaxed">
            Record crop harvests, track expected vs. actual yield, monitor sorting & packaging, manage storage facilities, audit crop movement history, and minimize post-harvest losses.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={loadAllData}
            disabled={refreshing}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-medium rounded-xl text-xs transition-colors flex items-center gap-1.5 border border-white/20"
            title="Refresh harvest data"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowAddBatchModal(true)}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-forest-950 font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Register New Harvest
          </button>
        </div>
      </div>

      {/* KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Harvested */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Total Harvested</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <Scale className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {dashboard ? `${dashboard.total_harvested_quintals.toFixed(1)} qtl` : '...'}
          </div>
          <div className="flex items-center gap-1.5 text-xs text-emerald-600 font-semibold mt-1">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Yield Achievement: {dashboard?.yield_achievement_pct || 100}%</span>
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Target: {dashboard ? `${dashboard.total_expected_quintals.toFixed(1)} qtl` : '0.0 qtl'}
          </div>
        </div>

        {/* Current Stored Inventory */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Stored In-Stock</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <Warehouse className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {dashboard ? `${dashboard.total_stored_quintals.toFixed(1)} qtl` : '...'}
          </div>
          <div className="text-xs text-blue-600 font-semibold mt-1">
            Across {dashboard?.total_storage_facilities || 2} active facilities
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            On-Farm Silos & APMC Warehouse bays
          </div>
        </div>

        {/* Post-Harvest Losses */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Post-Harvest Losses</span>
            <div className="p-2 rounded-lg bg-rose-50 text-rose-700">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700">
            {dashboard ? `${dashboard.total_lost_quintals.toFixed(1)} qtl` : '...'}
          </div>
          <div className="text-xs text-rose-600 font-semibold mt-1">
            Loss Rate: {dashboard?.overall_loss_percentage || 0}%
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Industry benchmark target: &lt; 8.0%
          </div>
        </div>

        {/* Dispatched to Market */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Market Dispatch</span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <Truck className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {dashboard ? `${dashboard.total_dispatched_quintals.toFixed(1)} qtl` : '...'}
          </div>
          <div className="text-xs text-amber-700 font-semibold mt-1">
            {batches.length} total registered batches
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Sold & commercial logistics active
          </div>
        </div>
      </div>

      {/* Main Tab Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-1.5 flex flex-wrap gap-1">
        <button
          onClick={() => setActiveTab('batches')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'batches'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Scale className="w-4 h-4" />
          Harvest Batches & Yield ({batches.length})
        </button>

        <button
          onClick={() => setActiveTab('processing')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'processing'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <PackageCheck className="w-4 h-4" />
          Processing & Packaging ({processings.length})
        </button>

        <button
          onClick={() => setActiveTab('storage')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'storage'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Warehouse className="w-4 h-4" />
          Storage & Inventory ({storages.length})
        </button>

        <button
          onClick={() => setActiveTab('movements')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'movements'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Truck className="w-4 h-4" />
          Crop Movement History ({movements.length})
        </button>

        <button
          onClick={() => setActiveTab('losses')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'losses'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Post-Harvest Loss Audit ({losses.length})
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'reports'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Layers className="w-4 h-4" />
          Performance Reports
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: HARVEST BATCHES & YIELD                                      */}
      {/* ==================================================================== */}
      {activeTab === 'batches' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search lot code, crop, variety, field plot..."
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={cropFilter}
                onChange={(e) => setCropFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Crops</option>
                <option value="Maize">Maize</option>
                <option value="Soybean">Soybean</option>
                <option value="Tomato">Tomato</option>
                <option value="Onion">Onion</option>
                <option value="Wheat">Wheat</option>
                <option value="Paddy">Paddy</option>
              </select>

              <select
                value={gradeFilter}
                onChange={(e) => setGradeFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Grades</option>
                <option value="Grade A">Grade A (Premium)</option>
                <option value="Grade B">Grade B (Standard)</option>
                <option value="Grade C">Grade C (Processing)</option>
              </select>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Statuses</option>
                <option value="HARVESTED">HARVESTED</option>
                <option value="PROCESSING">PROCESSING</option>
                <option value="STORED">STORED</option>
                <option value="DISPATCHED">DISPATCHED</option>
              </select>

              <button
                onClick={() => setShowAddBatchModal(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> New Batch
              </button>
            </div>
          </div>

          {/* Batches Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Lot Code & Crop</th>
                    <th className="p-3">Field Origin</th>
                    <th className="p-3">Harvest Date</th>
                    <th className="p-3">Expected Qty</th>
                    <th className="p-3">Actual Harvested</th>
                    <th className="p-3">Yield Variance</th>
                    <th className="p-3">Grade & Quality</th>
                    <th className="p-3">Moisture</th>
                    <th className="p-3">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredBatches.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400">
                        No harvest batches matching the selected filters.
                      </td>
                    </tr>
                  ) : (
                    filteredBatches.map((b) => (
                      <tr key={b.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{b.lot_code}</div>
                          <div className="text-[11px] text-emerald-700 font-medium">
                            {b.crop_name} · {b.crop_variety}
                          </div>
                        </td>
                        <td className="p-3 text-slate-700 font-medium">{b.field_plot}</td>
                        <td className="p-3 text-slate-600">
                          <div className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-slate-400" />
                            {b.harvest_date}
                          </div>
                        </td>
                        <td className="p-3 text-slate-600 font-mono">
                          {b.expected_quantity} {b.unit}
                        </td>
                        <td className="p-3 font-mono font-bold text-slate-900">
                          {b.actual_quantity} {b.unit}
                        </td>
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center gap-0.5 px-2 py-0.5 rounded text-[11px] font-bold ${
                              b.yield_variance >= 0
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                            }`}
                          >
                            {b.yield_variance >= 0 ? `+${b.yield_variance}` : b.yield_variance} {b.unit}
                            <span className="text-[10px] opacity-75">
                              ({b.yield_efficiency_pct}%)
                            </span>
                          </span>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              b.grade === 'Grade A'
                                ? 'bg-emerald-100 text-emerald-800'
                                : b.grade === 'Grade B'
                                ? 'bg-blue-100 text-blue-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {b.grade}
                          </span>
                          <span className="block text-[10px] text-slate-500 mt-0.5">
                            {b.quality_rating}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-slate-700">{b.moisture_content}%</td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              b.status === 'STORED'
                                ? 'bg-blue-50 text-blue-700 border border-blue-200'
                                : b.status === 'PROCESSING'
                                ? 'bg-purple-50 text-purple-700 border border-purple-200'
                                : b.status === 'DISPATCHED'
                                ? 'bg-slate-100 text-slate-700 border border-slate-200'
                                : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            }`}
                          >
                            {b.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 2: PROCESSING, CLEANING, SORTING & PACKAGING                    */}
      {/* ==================================================================== */}
      {activeTab === 'processing' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Post-Harvest Processing & Packaging Log
              </h3>
              <p className="text-xs text-slate-500">
                Winnower air-blast cleaning, manual sorting/grading into crates, and bag packaging.
              </p>
            </div>
            <button
              onClick={() => setShowAddProcessingModal(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Record Processing
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Activity Type</th>
                    <th className="p-3">Batch & Crop</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Input Quantity</th>
                    <th className="p-3">Usable Output</th>
                    <th className="p-3">Waste / Culls</th>
                    <th className="p-3">Packaging & Units</th>
                    <th className="p-3">Operator / Team</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {processings.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400">
                        No post-harvest processing operations recorded yet.
                      </td>
                    </tr>
                  ) : (
                    processings.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-bold text-slate-900">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-purple-50 text-purple-700 border border-purple-200">
                            <PackageCheck className="w-3 h-3" />
                            {p.activity_type}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{p.crop_name}</div>
                          <div className="text-[10px] text-slate-500">{p.lot_code}</div>
                        </td>
                        <td className="p-3 text-slate-600">{p.activity_date}</td>
                        <td className="p-3 font-mono">{p.input_quantity} qtl</td>
                        <td className="p-3 font-mono font-bold text-emerald-700">
                          {p.output_quantity} qtl
                        </td>
                        <td className="p-3 font-mono text-rose-600">
                          {p.waste_quantity > 0 ? `${p.waste_quantity} qtl` : '0 qtl'}
                        </td>
                        <td className="p-3">
                          <div className="font-medium text-slate-800">{p.packaging_type || 'Bulk'}</div>
                          <div className="text-[10px] text-slate-500">
                            {p.units_packed > 0 ? `${p.units_packed} units packed` : 'Unpacked'}
                          </div>
                        </td>
                        <td className="p-3 text-slate-700">{p.operator_name}</td>
                        <td className="p-3 text-slate-500 text-[11px] max-w-xs truncate">
                          {p.notes || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 3: STORAGE LOCATIONS & INVENTORY                                */}
      {/* ==================================================================== */}
      {activeTab === 'storage' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Crop Storage Locations & Inventory Tracking
              </h3>
              <p className="text-xs text-slate-500">
                Track temperature, relative humidity, current balance, and market dispatch from silos and warehouses.
              </p>
            </div>
            <button
              onClick={() => setShowAddStorageModal(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Deposit to Storage
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {storages.map((s) => (
              <div
                key={s.id}
                className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-3 relative hover:border-emerald-500/60 transition-all"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                      {s.facility_type}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900 mt-1">{s.facility_name}</h4>
                    <p className="text-xs text-slate-500">{s.storage_location}</p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                      s.status === 'STORED'
                        ? 'bg-emerald-100 text-emerald-800'
                        : s.status === 'PARTIALLY_DISPATCHED'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {s.status}
                  </span>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Batch / Crop:</span>
                    <span className="font-bold text-slate-800">
                      {s.crop_name} ({s.lot_code})
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Initially Stored:</span>
                    <span className="font-mono text-slate-700">{s.stored_quantity} qtl</span>
                  </div>
                  <div className="flex justify-between border-t border-slate-200/80 pt-1">
                    <span className="font-semibold text-slate-700">Current In-Stock:</span>
                    <span className="font-mono font-bold text-emerald-700 text-sm">
                      {s.current_quantity} qtl
                    </span>
                  </div>
                </div>

                {/* Storage Conditions */}
                <div className="grid grid-cols-2 gap-2 text-[11px] pt-1">
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-orange-50/70 border border-orange-100 text-orange-800">
                    <Thermometer className="w-3.5 h-3.5 text-orange-600" />
                    <span>Temp: {s.temperature_c ? `${s.temperature_c}°C` : 'N/A'}</span>
                  </div>
                  <div className="flex items-center gap-1.5 p-2 rounded-lg bg-cyan-50/70 border border-cyan-100 text-cyan-800">
                    <Droplets className="w-3.5 h-3.5 text-cyan-600" />
                    <span>RH: {s.humidity_pct ? `${s.humidity_pct}%` : 'N/A'}</span>
                  </div>
                </div>

                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">Date: {s.storage_date}</span>
                  {s.current_quantity > 0 && (
                    <button
                      onClick={() => {
                        setTargetStorageForDispatch(s);
                        setDispatchForm({
                          quantity: Math.min(10, s.current_quantity),
                          notes: 'Dispatched for commercial trade',
                        });
                        setShowDispatchModal(true);
                      }}
                      className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white rounded text-[11px] font-bold flex items-center gap-1 transition-colors"
                    >
                      <Truck className="w-3 h-3" /> Dispatch
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: CROP MOVEMENT HISTORY                                        */}
      {/* ==================================================================== */}
      {activeTab === 'movements' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Crop Movement & Custody Transfer Ledger
              </h3>
              <p className="text-xs text-slate-500">
                Complete audit trail of crop logistics from field plot, yard threshing, storage facilities, and mandi dispatch.
              </p>
            </div>
            <button
              onClick={() => setShowAddMovementModal(true)}
              className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-3.5 h-3.5" /> Log Movement
            </button>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Movement Type</th>
                    <th className="p-3">Batch & Crop</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Source Location</th>
                    <th className="p-3">Destination</th>
                    <th className="p-3">Quantity Moved</th>
                    <th className="p-3">Vehicle / Transporter</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {movements.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400">
                        No crop movements logged yet.
                      </td>
                    </tr>
                  ) : (
                    movements.map((m) => (
                      <tr key={m.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-bold">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              m.movement_type === 'INTAKE'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : m.movement_type === 'DISPATCH'
                                ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {m.movement_type}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{m.crop_name}</div>
                          <div className="text-[10px] text-slate-500">{m.lot_code}</div>
                        </td>
                        <td className="p-3 text-slate-600">{m.movement_date}</td>
                        <td className="p-3 text-slate-700 font-medium">{m.source_location}</td>
                        <td className="p-3 text-slate-900 font-bold flex items-center gap-1">
                          <ArrowRight className="w-3 h-3 text-slate-400 inline" />
                          {m.destination_location}
                        </td>
                        <td className="p-3 font-mono font-bold text-slate-900">
                          {m.quantity} {m.unit}
                        </td>
                        <td className="p-3">
                          <div className="text-slate-800 font-medium">
                            {m.vehicle_transport_id || 'On-Farm Hand Cart'}
                          </div>
                          <div className="text-[10px] text-slate-400">
                            {m.transporter_contact || '-'}
                          </div>
                        </td>
                        <td className="p-3 text-slate-500 text-[11px] max-w-xs truncate">
                          {m.notes || '-'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 5: POST-HARVEST LOSS AUDIT & ANALYTICS                           */}
      {/* ==================================================================== */}
      {activeTab === 'losses' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Post-Harvest Loss Tracking & Preventive Actions
              </h3>
              <p className="text-xs text-slate-500">
                Audit root causes at harvesting, sorting, storage, and transit to optimize economic return.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={lossStageFilter}
                onChange={(e) => setLossStageFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Loss Stages</option>
                <option value="HARVESTING">Harvesting</option>
                <option value="CLEANING_SORTING">Cleaning & Sorting</option>
                <option value="STORAGE">Storage</option>
                <option value="TRANSIT">Transit</option>
              </select>
              <button
                onClick={() => setShowAddLossModal(true)}
                className="px-3.5 py-1.5 bg-rose-600 hover:bg-rose-700 text-white font-semibold rounded-lg text-xs flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Record Loss
              </button>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Loss Stage</th>
                    <th className="p-3">Batch & Crop</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Loss Quantity</th>
                    <th className="p-3">% of Batch</th>
                    <th className="p-3">Root Cause Reason</th>
                    <th className="p-3">Preventive Action Applied</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredLosses.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="p-6 text-center text-slate-400">
                        No post-harvest loss incidents recorded for this filter.
                      </td>
                    </tr>
                  ) : (
                    filteredLosses.map((l) => (
                      <tr key={l.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3 font-bold">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                            <AlertTriangle className="w-3 h-3 text-rose-500" />
                            {l.loss_stage}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-semibold text-slate-800">{l.crop_name}</div>
                          <div className="text-[10px] text-slate-500">{l.lot_code}</div>
                        </td>
                        <td className="p-3 text-slate-600">{l.recorded_date}</td>
                        <td className="p-3 font-mono font-bold text-rose-700">
                          {l.loss_quantity} {l.unit}
                        </td>
                        <td className="p-3">
                          <span className="px-2 py-0.5 rounded bg-slate-100 font-bold text-slate-800 text-[11px]">
                            {l.loss_pct_of_batch || 0}%
                          </span>
                        </td>
                        <td className="p-3 text-slate-700 font-medium max-w-xs">{l.loss_reason}</td>
                        <td className="p-3 text-emerald-800 bg-emerald-50/40 rounded p-2 text-[11px] max-w-sm">
                          {l.preventive_measure || 'Reviewing standard operating procedures.'}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 6: PERFORMANCE REPORTS & ANALYTICS                              */}
      {/* ==================================================================== */}
      {activeTab === 'reports' && report && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Comprehensive Harvest & Post-Harvest Audit Report
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generated: {new Date(report.generated_at).toLocaleString()} · Nashik Smallholder Agricultural District
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4 text-slate-500" /> Print / Export Audit
              </button>
            </div>

            {/* Summary Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Total Harvest</span>
                <div className="text-xl font-black text-slate-900 mt-1">
                  {report.total_harvested_quintals} qtl
                </div>
                <span className="text-[10px] text-slate-400">{report.total_batches} batches</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">In-Stock Storage</span>
                <div className="text-xl font-black text-blue-700 mt-1">
                  {report.total_stored_quintals} qtl
                </div>
                <span className="text-[10px] text-slate-400">Warehouse & Silos</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Total Losses</span>
                <div className="text-xl font-black text-rose-700 mt-1">
                  {report.total_lost_quintals} qtl
                </div>
                <span className="text-[10px] text-rose-500">Loss Rate: {report.overall_loss_percentage}%</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Grade A Ratio</span>
                <div className="text-xl font-black text-emerald-700 mt-1">
                  {report.grade_breakdown['Grade A'] || 0} qtl
                </div>
                <span className="text-[10px] text-emerald-600">Premium Export Quality</span>
              </div>
            </div>

            {/* Crop Performance Breakdown Table */}
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Crop-by-Crop Harvest & Post-Harvest Ledger
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden mb-6">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Crop Name</th>
                    <th className="p-3">Batches</th>
                    <th className="p-3">Harvested Qty</th>
                    <th className="p-3">Currently Stored</th>
                    <th className="p-3">Recorded Losses</th>
                    <th className="p-3">Loss Rate %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.crop_breakdown.map((c) => (
                    <tr key={c.crop_name} className="hover:bg-slate-50/60">
                      <td className="p-3 font-bold text-slate-900">{c.crop_name}</td>
                      <td className="p-3 text-slate-600">{c.batches_count}</td>
                      <td className="p-3 font-mono font-bold text-slate-800">
                        {c.total_harvested} {c.unit}
                      </td>
                      <td className="p-3 font-mono text-blue-700 font-semibold">
                        {c.total_stored} {c.unit}
                      </td>
                      <td className="p-3 font-mono text-rose-600 font-semibold">
                        {c.total_lost} {c.unit}
                      </td>
                      <td className="p-3">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                            c.loss_pct <= 5.0
                              ? 'bg-emerald-100 text-emerald-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {c.loss_pct}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Stage Loss Breakdown */}
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Loss Distribution by Operational Stage
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {Object.entries(report.loss_by_stage).map(([stage, qty]) => (
                <div key={stage} className="p-3 rounded-lg border border-slate-200 bg-slate-50/60 text-xs">
                  <div className="text-[10px] text-slate-500 font-bold uppercase">{stage}</div>
                  <div className="text-base font-black text-slate-800 mt-1">{qty} qtl</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: REGISTER NEW HARVEST BATCH                                   */}
      {/* ==================================================================== */}
      {showAddBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Scale className="w-5 h-5 text-emerald-600" />
                Register Crop Harvest Batch
              </h3>
              <button
                onClick={() => setShowAddBatchModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateBatch} className="space-y-4 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Crop Name *</label>
                  <input
                    type="text"
                    required
                    value={batchForm.crop_name}
                    onChange={(e) => setBatchForm({ ...batchForm, crop_name: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                    placeholder="e.g. Maize, Soybean, Tomato"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Crop Variety *</label>
                  <input
                    type="text"
                    required
                    value={batchForm.crop_variety}
                    onChange={(e) => setBatchForm({ ...batchForm, crop_variety: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                    placeholder="e.g. Pioneer 3396, JS-335"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Field Plot Origin *</label>
                  <input
                    type="text"
                    required
                    value={batchForm.field_plot}
                    onChange={(e) => setBatchForm({ ...batchForm, field_plot: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                    placeholder="e.g. North Plot - 3.0 ac"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Harvest Date *</label>
                  <input
                    type="date"
                    required
                    value={batchForm.harvest_date}
                    onChange={(e) => setBatchForm({ ...batchForm, harvest_date: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Expected Yield (qtl) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={batchForm.expected_quantity}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, expected_quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500 font-mono"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Actual Harvested (qtl) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={batchForm.actual_quantity}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, actual_quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500 font-mono font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Quality Grade</label>
                  <select
                    value={batchForm.grade}
                    onChange={(e) => setBatchForm({ ...batchForm, grade: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                  >
                    <option value="Grade A">Grade A (Premium)</option>
                    <option value="Grade B">Grade B (Standard)</option>
                    <option value="Grade C">Grade C (Processing)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Quality Rating</label>
                  <select
                    value={batchForm.quality_rating}
                    onChange={(e) => setBatchForm({ ...batchForm, quality_rating: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                  >
                    <option value="Excellent">Excellent</option>
                    <option value="Good">Good</option>
                    <option value="Fair">Fair</option>
                    <option value="Poor">Poor</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Moisture (%)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={batchForm.moisture_content}
                    onChange={(e) =>
                      setBatchForm({ ...batchForm, moisture_content: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Harvest Notes</label>
                <textarea
                  rows={2}
                  value={batchForm.notes || ''}
                  onChange={(e) => setBatchForm({ ...batchForm, notes: e.target.value })}
                  placeholder="e.g. Combine cutting completed under dry conditions, grain well filled."
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddBatchModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                >
                  Confirm Registration
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: RECORD PROCESSING ACTIVITY                                   */}
      {/* ==================================================================== */}
      {showAddProcessingModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <PackageCheck className="w-5 h-5 text-purple-600" />
                Record Post-Harvest Processing
              </h3>
              <button
                onClick={() => setShowAddProcessingModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateProcessing} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Target Harvest Batch *</label>
                <select
                  required
                  value={processingForm.batch_id}
                  onChange={(e) => setProcessingForm({ ...processingForm, batch_id: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.lot_code} · {b.crop_name} ({b.actual_quantity} qtl)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Activity Type *</label>
                  <select
                    value={processingForm.activity_type}
                    onChange={(e) => setProcessingForm({ ...processingForm, activity_type: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white font-bold"
                  >
                    <option value="CLEANING">Cleaning & Winnower</option>
                    <option value="SORTING_GRADING">Sorting & Grading</option>
                    <option value="PACKAGING">Packaging into Bags/Crates</option>
                    <option value="DRYING">Sun / Air Drying</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Operator / Team *</label>
                  <input
                    type="text"
                    required
                    value={processingForm.operator_name}
                    onChange={(e) => setProcessingForm({ ...processingForm, operator_name: e.target.value })}
                    placeholder="e.g. Ramesh Shinde"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Input Qty (qtl)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={processingForm.input_quantity}
                    onChange={(e) =>
                      setProcessingForm({
                        ...processingForm,
                        input_quantity: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Output Usable (qtl)</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={processingForm.output_quantity}
                    onChange={(e) =>
                      setProcessingForm({
                        ...processingForm,
                        output_quantity: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-emerald-700 outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Waste / Cull (qtl)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={processingForm.waste_quantity || 0}
                    onChange={(e) =>
                      setProcessingForm({
                        ...processingForm,
                        waste_quantity: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono text-rose-600 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Packaging Type</label>
                  <input
                    type="text"
                    value={processingForm.packaging_type || ''}
                    onChange={(e) => setProcessingForm({ ...processingForm, packaging_type: e.target.value })}
                    placeholder="e.g. Jute Bags 50kg, Crates 20kg"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Units Packed</label>
                  <input
                    type="number"
                    value={processingForm.units_packed || 0}
                    onChange={(e) =>
                      setProcessingForm({ ...processingForm, units_packed: parseInt(e.target.value, 10) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddProcessingModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white font-bold rounded-lg text-xs"
                >
                  Save Processing Record
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: STORE TO FACILITY                                            */}
      {/* ==================================================================== */}
      {showAddStorageModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Warehouse className="w-5 h-5 text-blue-600" />
                Deposit Crop to Storage Facility
              </h3>
              <button
                onClick={() => setShowAddStorageModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateStorage} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Target Harvest Batch *</label>
                <select
                  required
                  value={storageForm.batch_id}
                  onChange={(e) => setStorageForm({ ...storageForm, batch_id: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.lot_code} · {b.crop_name} ({b.actual_quantity} qtl)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Facility Name *</label>
                  <input
                    type="text"
                    required
                    value={storageForm.facility_name}
                    onChange={(e) => setStorageForm({ ...storageForm, facility_name: e.target.value })}
                    placeholder="e.g. On-Farm Aerated Silo 1"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Facility Type</label>
                  <select
                    value={storageForm.facility_type}
                    onChange={(e) => setStorageForm({ ...storageForm, facility_type: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white font-medium"
                  >
                    <option value="SILO">Silo</option>
                    <option value="WAREHOUSE">Warehouse / Godown</option>
                    <option value="COLD_STORAGE">Cold Storage</option>
                    <option value="ON_FARM">On-Farm Barn</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Location Bin / Bay *</label>
                  <input
                    type="text"
                    required
                    value={storageForm.storage_location}
                    onChange={(e) => setStorageForm({ ...storageForm, storage_location: e.target.value })}
                    placeholder="e.g. Bin B-02, Bay 4"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Stored Qty (qtl) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={storageForm.stored_quantity}
                    onChange={(e) =>
                      setStorageForm({ ...storageForm, stored_quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Temperature (°C)</label>
                  <input
                    type="number"
                    step="0.5"
                    value={storageForm.temperature_c || ''}
                    onChange={(e) =>
                      setStorageForm({ ...storageForm, temperature_c: parseFloat(e.target.value) || undefined })
                    }
                    placeholder="e.g. 19.5"
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Relative Humidity (%)</label>
                  <input
                    type="number"
                    step="1"
                    value={storageForm.humidity_pct || ''}
                    onChange={(e) =>
                      setStorageForm({ ...storageForm, humidity_pct: parseFloat(e.target.value) || undefined })
                    }
                    placeholder="e.g. 60"
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddStorageModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs"
                >
                  Deposit Crop
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: DISPATCH FROM STORAGE                                        */}
      {/* ==================================================================== */}
      {showDispatchModal && targetStorageForDispatch && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-amber-600" />
                Dispatch from Storage
              </h3>
              <button
                onClick={() => setShowDispatchModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1">
              <div className="text-slate-500">
                Facility: <span className="font-bold text-slate-800">{targetStorageForDispatch.facility_name}</span>
              </div>
              <div className="text-slate-500">
                Crop: <span className="font-bold text-emerald-800">{targetStorageForDispatch.crop_name}</span>
              </div>
              <div className="text-slate-500">
                Available In-Stock:{' '}
                <span className="font-mono font-bold text-emerald-700">
                  {targetStorageForDispatch.current_quantity} qtl
                </span>
              </div>
            </div>

            <form onSubmit={handleDispatchStorage} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Dispatch Quantity (qtl) *</label>
                <input
                  type="number"
                  step="0.1"
                  max={targetStorageForDispatch.current_quantity}
                  min={0.1}
                  required
                  value={dispatchForm.quantity}
                  onChange={(e) =>
                    setDispatchForm({ ...dispatchForm, quantity: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-sm outline-none focus:ring-1 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Destination & Purpose Notes</label>
                <textarea
                  rows={2}
                  value={dispatchForm.notes}
                  onChange={(e) => setDispatchForm({ ...dispatchForm, notes: e.target.value })}
                  placeholder="e.g. Sent to Nashik APMC Mandi platform or commercial buyer"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowDispatchModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-xs"
                >
                  Confirm Dispatch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: LOG CROP MOVEMENT                                            */}
      {/* ==================================================================== */}
      {showAddMovementModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Truck className="w-5 h-5 text-blue-600" />
                Log Crop Movement & Transfer
              </h3>
              <button
                onClick={() => setShowAddMovementModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateMovement} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Target Harvest Batch *</label>
                <select
                  required
                  value={movementForm.batch_id}
                  onChange={(e) => setMovementForm({ ...movementForm, batch_id: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.lot_code} · {b.crop_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Movement Type</label>
                  <select
                    value={movementForm.movement_type}
                    onChange={(e) => setMovementForm({ ...movementForm, movement_type: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white font-bold"
                  >
                    <option value="INTAKE">Field Intake</option>
                    <option value="TRANSFER">Internal Transfer</option>
                    <option value="DISPATCH">Mandi / Market Dispatch</option>
                    <option value="DISCARD">Spoilage Discard</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Quantity (qtl) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={movementForm.quantity}
                    onChange={(e) =>
                      setMovementForm({ ...movementForm, quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Source Location *</label>
                  <input
                    type="text"
                    required
                    value={movementForm.source_location}
                    onChange={(e) => setMovementForm({ ...movementForm, source_location: e.target.value })}
                    placeholder="e.g. Field Plot or Silo 1"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Destination Location *</label>
                  <input
                    type="text"
                    required
                    value={movementForm.destination_location}
                    onChange={(e) => setMovementForm({ ...movementForm, destination_location: e.target.value })}
                    placeholder="e.g. APMC Mandi or Central Godown"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Vehicle / Transport ID</label>
                  <input
                    type="text"
                    value={movementForm.vehicle_transport_id || ''}
                    onChange={(e) => setMovementForm({ ...movementForm, vehicle_transport_id: e.target.value })}
                    placeholder="e.g. Tractor Trolley MH-15-4021"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Transporter Contact</label>
                  <input
                    type="text"
                    value={movementForm.transporter_contact || ''}
                    onChange={(e) => setMovementForm({ ...movementForm, transporter_contact: e.target.value })}
                    placeholder="e.g. Pandurang Shinde"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddMovementModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs"
                >
                  Record Movement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: RECORD POST-HARVEST LOSS                                     */}
      {/* ==================================================================== */}
      {showAddLossModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
                Record Post-Harvest Loss Incident
              </h3>
              <button
                onClick={() => setShowAddLossModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleRecordLoss} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Target Harvest Batch *</label>
                <select
                  required
                  value={lossForm.batch_id}
                  onChange={(e) => setLossForm({ ...lossForm, batch_id: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.lot_code} · {b.crop_name} ({b.actual_quantity} qtl)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Loss Stage *</label>
                  <select
                    value={lossForm.loss_stage}
                    onChange={(e) => setLossForm({ ...lossForm, loss_stage: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white font-bold text-rose-700"
                  >
                    <option value="HARVESTING">Harvesting Stage</option>
                    <option value="CLEANING_SORTING">Cleaning & Sorting</option>
                    <option value="STORAGE">Storage Facility</option>
                    <option value="TRANSIT">Transportation / Transit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Loss Quantity (qtl) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={lossForm.loss_quantity}
                    onChange={(e) =>
                      setLossForm({ ...lossForm, loss_quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-rose-600 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Root Cause / Reason *</label>
                <input
                  type="text"
                  required
                  value={lossForm.loss_reason}
                  onChange={(e) => setLossForm({ ...lossForm, loss_reason: e.target.value })}
                  placeholder="e.g. Mechanical shattering, moisture rot, rodent damage, transport spillage"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Preventive Action Applied</label>
                <textarea
                  rows={2}
                  value={lossForm.preventive_measure || ''}
                  onChange={(e) => setLossForm({ ...lossForm, preventive_measure: e.target.value })}
                  placeholder="e.g. Calibrated combine reel speed, sealed silo aeration duct, improved crate padding"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddLossModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-xs"
                >
                  Record Loss Incident
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Helpful Farm Knowledge Banner */}
      <div className="p-4 rounded-xl bg-forest-50/70 border border-forest-200/70 flex items-start gap-3">
        <div className="p-2 rounded-lg bg-forest-100 text-forest-800 shrink-0">
          <Info className="w-4 h-4" />
        </div>
        <div className="text-xs text-forest-900 leading-relaxed">
          <span className="font-bold">Post-Harvest Best Practices: </span>
          Maintain moisture content below 12.5% for Maize and Wheat before hermetic or aerated silo storage. For perishables such as Tomato, conduct morning harvest prior to ambient heat build-up and utilize ventilated crates to curtail bacterial soft rot and mechanical compression losses.
        </div>
      </div>
    </div>
  );
};
