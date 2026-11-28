import React, { useState, useEffect } from 'react';
import {
  Calendar,
  CheckCircle2,
  XCircle,
  Plus,
  AlertTriangle,
  RefreshCw,
  Clock,
  Layers,
} from 'lucide-react';
import { FarmActivityTask, InventoryItem, FarmActivityTaskCreate } from './types';
import { inventoryApi } from './inventoryApi';

interface TasksManagerProps {
  items: InventoryItem[];
  onStockUpdated: () => void;
}

export const TasksManager: React.FC<TasksManagerProps> = ({ items, onStockUpdated }) => {
  const [tasks, setTasks] = useState<FarmActivityTask[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  // New task form state
  const [title, setTitle] = useState('');
  const [activityType, setActivityType] = useState('Fertilizer Application');
  const [scheduledDate, setScheduledDate] = useState(
    new Date(Date.now() + 86400000).toISOString().split('T')[0]
  );
  const [cropType, setCropType] = useState('Tomato');
  const [plotName, setPlotName] = useState('Plot A - North');
  const [selectedItemId, setSelectedItemId] = useState<string>(items[0]?.id || '');
  const [plannedQuantity, setPlannedQuantity] = useState<number | ''>('');
  const [reserveStock, setReserveStock] = useState(true);
  const [notes, setNotes] = useState('');
  const [creating, setCreating] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadTasks = async () => {
    setLoading(true);
    try {
      const data = await inventoryApi.getTasks(statusFilter);
      setTasks(data);
    } catch (err) {
      console.error('Failed to load tasks:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, [statusFilter]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Task title is required.');
      return;
    }

    setCreating(true);
    setError(null);
    try {
      const selectedItem = items.find((i) => i.id === selectedItemId);
      const payload: FarmActivityTaskCreate = {
        title: title.trim(),
        activity_type: activityType,
        scheduled_date: scheduledDate,
        crop_type: cropType.trim() || undefined,
        plot_name: plotName.trim() || undefined,
        inventory_item_id: selectedItemId || undefined,
        planned_quantity: plannedQuantity !== '' ? Number(plannedQuantity) : undefined,
        unit: selectedItem ? selectedItem.unit : undefined,
        reserve_stock: reserveStock,
        notes: notes.trim() || undefined,
      };

      await inventoryApi.createTask(payload);
      setIsCreateOpen(false);
      setTitle('');
      setPlannedQuantity('');
      setNotes('');
      await loadTasks();
      onStockUpdated();
    } catch (err: any) {
      setError(err.response?.data?.detail || err.message || 'Failed to create task');
    } finally {
      setCreating(false);
    }
  };

  const handleCompleteTask = async (task: FarmActivityTask) => {
    if (task.inventory_deducted) {
      alert('Inventory for this activity was already deducted upon previous completion.');
      return;
    }

    const inputQty = prompt(
      `Confirm actual quantity of ${task.item_name || 'resource'} used (${task.unit || 'units'}):`,
      String(task.planned_quantity || '')
    );
    if (inputQty === null) return; // user cancelled prompt

    const confirmedQty = Number(inputQty);
    if (isNaN(confirmedQty) || confirmedQty < 0) {
      alert('Please enter a valid positive quantity.');
      return;
    }

    setActionLoading(task.id);
    try {
      await inventoryApi.completeTask(task.id, confirmedQty, 'Completed from Farm Calendar');
      await loadTasks();
      onStockUpdated();
    } catch (err: any) {
      alert(err.response?.data?.detail || err.message || 'Failed to complete task');
    } finally {
      setActionLoading(null);
    }
  };

  const handleCancelTask = async (task: FarmActivityTask) => {
    if (!confirm(`Are you sure you want to cancel '${task.title}'? Any reserved stock will be released.`)) {
      return;
    }

    setActionLoading(task.id);
    try {
      await inventoryApi.cancelTask(task.id, 'Cancelled by farmer');
      await loadTasks();
      onStockUpdated();
    } catch (err: any) {
      alert(err.response?.data?.detail || err.message || 'Failed to cancel task');
    } finally {
      setActionLoading(null);
    }
  };

  const selectedItemObj = items.find((i) => i.id === selectedItemId);

  return (
    <div className="space-y-6">
      {/* Header and Controls */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-800 bg-emerald-100 px-2.5 py-0.5 rounded-full">
              Resource Availability & Calendar
            </span>
            <span className="text-xs text-slate-500 font-medium">Smart Scheduling</span>
          </div>
          <h2 className="text-base font-black text-slate-900 mt-1">Field Activity Calendar & Resource Allocation</h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Planned activities automatically check stock sufficiency, reserve inputs, and deduct only upon confirmation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsCreateOpen(true)}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Schedule Activity</span>
          </button>
          <button
            onClick={loadTasks}
            className="p-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl"
            title="Refresh"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {['ALL', 'PLANNED', 'COMPLETED', 'CANCELLED'].map((st) => (
          <button
            key={st}
            onClick={() => setStatusFilter(st)}
            className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all ${
              statusFilter === st
                ? 'bg-slate-900 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {st}
          </button>
        ))}
      </div>

      {/* Task List */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading farm tasks...</div>
      ) : tasks.length === 0 ? (
        <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
          <Calendar className="w-8 h-8 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-700">No scheduled tasks found</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Schedule a field task with required fertilizers, seeds, or sprays to verify stock sufficiency.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {tasks.map((t) => {
            const isCompleted = t.status === 'COMPLETED';
            const isCancelled = t.status === 'CANCELLED';
            const isPlanned = t.status === 'PLANNED';
            const hasShortage = isPlanned && t.is_stock_sufficient === false;

            return (
              <div
                key={t.id}
                className={`bg-white rounded-2xl border p-5 shadow-sm space-y-3 flex flex-col justify-between transition-all ${
                  hasShortage
                    ? 'border-amber-300 bg-amber-50/20'
                    : isCompleted
                    ? 'border-emerald-200 bg-emerald-50/10'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase">
                        {t.activity_type}
                      </span>
                      <h3 className="text-sm font-black text-slate-900 mt-1">{t.title}</h3>
                    </div>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isCompleted
                          ? 'bg-emerald-100 text-emerald-800'
                          : isCancelled
                          ? 'bg-slate-200 text-slate-600'
                          : hasShortage
                          ? 'bg-red-100 text-red-800'
                          : 'bg-blue-100 text-blue-800'
                      }`}
                    >
                      {t.status}
                    </span>
                  </div>

                  <div className="mt-3 space-y-1.5 text-xs text-slate-600">
                    <div className="flex items-center gap-1.5">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      <span>Scheduled: <strong className="text-slate-800">{t.scheduled_date}</strong></span>
                    </div>

                    {(t.crop_type || t.plot_name) && (
                      <div className="flex items-center gap-1.5">
                        <Layers className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {t.crop_type && <strong className="text-emerald-700">{t.crop_type}</strong>}
                          {t.crop_type && t.plot_name && ' · '}
                          {t.plot_name}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Resource Allocation Box */}
                  {t.item_name && (
                    <div className="mt-3 p-3 bg-slate-50 rounded-xl border border-slate-100 text-xs space-y-1.5">
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Input Required:</span>
                        <span className="font-bold text-slate-800">{t.item_name}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-slate-500 font-medium">Planned Quantity:</span>
                        <span className="font-bold text-slate-900">
                          {t.planned_quantity} {t.unit}
                        </span>
                      </div>

                      {isPlanned && (
                        <>
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-slate-500">Available Stock:</span>
                            <span className={`font-bold ${hasShortage ? 'text-red-600' : 'text-emerald-700'}`}>
                              {t.available_stock} {t.unit}
                            </span>
                          </div>
                          <div className="flex justify-between items-center text-[11px]">
                            <span className="text-slate-500">Projected Balance:</span>
                            <span className="font-semibold text-slate-700">
                              {t.projected_stock_after} {t.unit}
                            </span>
                          </div>

                          {hasShortage && (
                            <div className="pt-1 flex items-center gap-1 text-[11px] text-red-600 font-bold">
                              <AlertTriangle className="w-3 h-3 shrink-0" />
                              <span>Shortage! Purchase {(Number(t.planned_quantity) - Number(t.available_stock)).toFixed(1)} {t.unit}</span>
                            </div>
                          )}
                        </>
                      )}

                      {isCompleted && (
                        <div className="pt-1 flex items-center justify-between text-[11px] border-t border-slate-200/60">
                          <span className="text-emerald-700 font-bold flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Stock Deducted
                          </span>
                          <span className="font-bold text-slate-700">
                            {t.confirmed_quantity} {t.unit}
                          </span>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Actions */}
                {isPlanned && (
                  <div className="pt-2 flex items-center gap-2 border-t border-slate-100">
                    <button
                      onClick={() => handleCompleteTask(t)}
                      disabled={actionLoading === t.id}
                      className="flex-1 py-1.5 px-3 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-all shadow-sm flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Complete & Deduct</span>
                    </button>
                    <button
                      onClick={() => handleCancelTask(t)}
                      disabled={actionLoading === t.id}
                      className="py-1.5 px-2.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all"
                      title="Cancel Task"
                    >
                      <XCircle className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Schedule Activity Modal */}
      {isCreateOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
          <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 my-8 border border-slate-100">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                  <Calendar className="w-4 h-4" />
                </div>
                <h3 className="text-base font-black text-slate-800">Schedule Field Activity</h3>
              </div>
              <button onClick={() => setIsCreateOpen(false)} className="text-slate-400 hover:text-slate-600">
                <XCircle className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <div className="mt-3 p-2.5 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl">
                {error}
              </div>
            )}

            <form onSubmit={handleCreateTask} className="mt-4 space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Activity Title *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Basal Urea Application for Tomato"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Activity Type</label>
                  <select
                    value={activityType}
                    onChange={(e) => setActivityType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
                  >
                    <option value="Fertilizer Application">Fertilizer Application</option>
                    <option value="Pesticide Spraying">Pesticide Spraying</option>
                    <option value="Sowing / Planting">Sowing / Planting</option>
                    <option value="Weeding">Weeding</option>
                    <option value="Irrigation">Irrigation</option>
                    <option value="Harvesting">Harvesting</option>
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Scheduled Date *</label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Crop</label>
                  <input
                    type="text"
                    placeholder="Tomato, Maize, etc."
                    value={cropType}
                    onChange={(e) => setCropType(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Plot Name</label>
                  <input
                    type="text"
                    placeholder="Plot 1 - North"
                    value={plotName}
                    onChange={(e) => setPlotName(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/80 space-y-3">
                <span className="font-bold text-slate-800 block">Inventory Resource Allocation</span>
                <div>
                  <label className="block font-semibold text-slate-600 mb-1">Select Farm Input</label>
                  <select
                    value={selectedItemId}
                    onChange={(e) => setSelectedItemId(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                  >
                    <option value="">(None - No input required)</option>
                    {items.map((i) => (
                      <option key={i.id} value={i.id}>
                        {i.name} (Available: {i.available_quantity} {i.unit})
                      </option>
                    ))}
                  </select>
                </div>

                {selectedItemObj && (
                  <div>
                    <label className="block font-semibold text-slate-600 mb-1">
                      Planned Quantity ({selectedItemObj.unit})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0.1"
                      placeholder="e.g. 20"
                      value={plannedQuantity}
                      onChange={(e) => setPlannedQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-xl bg-white"
                    />

                    <label className="mt-2 flex items-center gap-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={reserveStock}
                        onChange={(e) => setReserveStock(e.target.checked)}
                        className="w-3.5 h-3.5 text-emerald-600 rounded"
                      />
                      <span className="text-[11px] text-slate-700">
                        Reserve this quantity so it is marked allocated for this task
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="px-3 py-1.5 text-slate-600 hover:bg-slate-100 rounded-xl"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={creating}
                  className="px-4 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl disabled:opacity-50"
                >
                  {creating ? 'Scheduling...' : 'Save Activity'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
