import React, { useState, useEffect } from 'react';
import {
  BrainCircuit,
  Plus,
  Trash2,
  Edit2,
  Check,
  X,
  Loader2,
  Sprout,
  Sparkles,
  ToggleLeft,
  ToggleRight,
  ShieldCheck,
  AlertTriangle,
} from 'lucide-react';
import { memoryApi } from './assistantApi';
import type { FarmerMemoryItem } from './types';

const CATEGORY_META: Record<string, { label: string; icon: string; color: string; bg: string }> = {
  crop_details: {
    label: 'Crop Details',
    icon: '🌱',
    color: 'text-emerald-800',
    bg: 'bg-emerald-50 border-emerald-200',
  },
  farm_details: {
    label: 'Farm & Land Details',
    icon: '🏡',
    color: 'text-forest-800',
    bg: 'bg-forest-50 border-forest-200',
  },
  farming_preferences: {
    label: 'Farming Preferences',
    icon: '🌿',
    color: 'text-teal-800',
    bg: 'bg-teal-50 border-teal-200',
  },
  agricultural_history: {
    label: 'Farm Notes & Goals',
    icon: '📋',
    color: 'text-sky-800',
    bg: 'bg-sky-50 border-sky-200',
  },
};

export const FarmerMemoryPanel: React.FC = () => {
  const [memories, setMemories] = useState<FarmerMemoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [autoEnabled, setAutoEnabled] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState('');
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);

  // New Memory Form State
  const [newCategory, setNewCategory] = useState('crop_details');
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [savingNew, setSavingNew] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const [listRes, setRes] = await Promise.all([
        memoryApi.listMemories(),
        memoryApi.getSettings(),
      ]);
      setMemories(listRes.memories || []);
      setAutoEnabled(setRes.auto_memory_enabled);
    } catch (err) {
      console.error('Failed to load farmer memories:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleAutoMemory = async () => {
    try {
      const updated = await memoryApi.updateSettings(!autoEnabled);
      setAutoEnabled(updated.auto_memory_enabled);
    } catch (err) {
      console.error('Failed to update memory setting:', err);
    }
  };

  const startEditing = (m: FarmerMemoryItem) => {
    setEditingId(m.id);
    setEditValue(m.value);
  };

  const handleSaveEdit = async (m: FarmerMemoryItem) => {
    if (!editValue.trim()) return;
    try {
      const updated = await memoryApi.updateMemory(m.id, editValue.trim(), m.category);
      setMemories((prev) => prev.map((item) => (item.id === m.id ? updated : item)));
      setEditingId(null);
    } catch (err) {
      console.error('Failed to update memory:', err);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await memoryApi.deleteMemory(id);
      setMemories((prev) => prev.filter((m) => m.id !== id));
      setDeletingId(null);
    } catch (err) {
      console.error('Failed to delete memory:', err);
    }
  };

  const handleClearAll = async () => {
    try {
      await memoryApi.clearAllMemories();
      setMemories([]);
      setShowClearConfirm(false);
    } catch (err) {
      console.error('Failed to clear memories:', err);
    }
  };

  const handleCreateMemory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKey.trim() || !newValue.trim() || savingNew) return;

    setSavingNew(true);
    try {
      const created = await memoryApi.createMemory(
        newCategory,
        newKey.trim().toLowerCase().replace(/\s+/g, '_'),
        newValue.trim()
      );
      setMemories((prev) => [created, ...prev.filter((m) => m.key !== created.key)]);
      setShowAddModal(false);
      setNewKey('');
      setNewValue('');
    } catch (err) {
      console.error('Failed to add memory:', err);
    } finally {
      setSavingNew(false);
    }
  };

  // Group memories
  const grouped: Record<string, FarmerMemoryItem[]> = {};
  for (const m of memories) {
    const cat = m.category || 'farm_details';
    if (!grouped[cat]) grouped[cat] = [];
    grouped[cat].push(m);
  }

  return (
    <div className="space-y-4">
      {/* ── Explanation Header ── */}
      <div className="bg-forest-50/70 border border-forest-100 rounded-2xl p-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs shadow-2xs">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-forest-800 text-white flex items-center justify-center shrink-0">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-forest-950 text-sm">
              Farmer Memory &amp; Farm Profile
            </h3>
            <p className="text-[11px] text-forest-800/80 mt-0.5 leading-relaxed max-w-xl">
              AgriMind AI remembers your crops, land size, soil type, and farming preferences across consultations so you receive personalized advice without having to repeat your farm details.
            </p>
          </div>
        </div>

        {/* Auto-memory toggle button */}
        <div className="flex items-center gap-2 self-end sm:self-center bg-white px-3 py-1.5 rounded-xl border border-forest-200/80 shrink-0">
          <span className="text-[11px] font-semibold text-slate-700">Auto-Remember</span>
          <button
            onClick={handleToggleAutoMemory}
            className="flex items-center text-forest-800 hover:text-forest-900 transition-colors"
            title={autoEnabled ? 'Disable automatic memory collection' : 'Enable automatic memory collection'}
          >
            {autoEnabled ? (
              <ToggleRight className="w-6 h-6 text-emerald-600" />
            ) : (
              <ToggleLeft className="w-6 h-6 text-slate-400" />
            )}
          </button>
        </div>
      </div>

      {/* ── Action Toolbar ── */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 px-3 py-2 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-semibold shadow-xs transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Farm Detail</span>
          </button>

          <span className="text-[11px] text-slate-400">
            {memories.length} fact{memories.length !== 1 ? 's' : ''} stored
          </span>
        </div>

        {memories.length > 0 && (
          <button
            onClick={() => setShowClearConfirm(true)}
            className="text-[11px] text-red-600 hover:text-red-800 hover:bg-red-50 px-2.5 py-1.5 rounded-lg font-medium transition-colors"
          >
            Clear All
          </button>
        )}
      </div>

      {/* ── Clear All Confirmation Modal ── */}
      {showClearConfirm && (
        <div className="p-4 bg-red-50 border border-red-200 rounded-2xl flex items-center justify-between gap-3 text-xs text-red-800">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-red-600" />
            <span>Are you sure you want to forget all saved farm memories? This cannot be undone.</span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={handleClearAll}
              className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white font-bold rounded-lg text-xs"
            >
              Yes, Clear All
            </button>
            <button
              onClick={() => setShowClearConfirm(false)}
              className="px-2.5 py-1 text-slate-600 hover:text-slate-900 text-xs"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* ── Add Fact Modal / Dialog ── */}
      {showAddModal && (
        <form
          onSubmit={handleCreateMemory}
          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-3"
        >
          <div className="flex items-center justify-between border-b border-slate-100 pb-2">
            <h4 className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-forest-700" />
              <span>Record a Farming Fact</span>
            </h4>
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="p-1 text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                Category
              </label>
              <select
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                className="w-full text-xs p-2 border border-slate-200 rounded-xl bg-slate-50 focus:outline-none focus:ring-1 focus:ring-forest-600"
              >
                <option value="crop_details">🌱 Crop Details</option>
                <option value="farm_details">🏡 Farm &amp; Land Details</option>
                <option value="farming_preferences">🌿 Farming Preferences</option>
                <option value="agricultural_history">📋 Farm Notes &amp; Goals</option>
              </select>
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                Fact Label
              </label>
              <input
                type="text"
                value={newKey}
                onChange={(e) => setNewKey(e.target.value)}
                placeholder="e.g. Cultivated Crops, Soil Type"
                className="w-full text-xs p-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-forest-600"
                required
              />
            </div>

            <div>
              <label className="block text-[10px] font-semibold text-slate-600 mb-1">
                Detail / Value
              </label>
              <input
                type="text"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                placeholder="e.g. Tomato, 2 Acres, Red Loam"
                className="w-full text-xs p-2 border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-forest-600"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowAddModal(false)}
              className="px-3 py-1.5 text-xs text-slate-600 hover:text-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew || !newKey.trim() || !newValue.trim()}
              className="px-4 py-1.5 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-semibold disabled:opacity-50 flex items-center gap-1"
            >
              {savingNew ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Check className="w-3.5 h-3.5" />}
              <span>Save to Memory</span>
            </button>
          </div>
        </form>
      )}

      {/* ── Memories List ── */}
      {loading ? (
        <div className="py-12 flex flex-col items-center justify-center text-slate-400 gap-2">
          <Loader2 className="w-6 h-6 animate-spin text-forest-700" />
          <span className="text-xs">Loading farm memory…</span>
        </div>
      ) : memories.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-forest-50 text-forest-800 flex items-center justify-center mx-auto">
            <Sprout className="w-6 h-6" />
          </div>
          <h4 className="text-sm font-bold text-slate-800">No Farm Memories Stored Yet</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
            As you chat with AgriMind AI, it will automatically remember key facts like your crops, land size, and soil type. Or click <strong>&ldquo;Add Farm Detail&rdquo;</strong> to record them right now!
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {Object.entries(grouped).map(([category, items]) => {
            const meta = CATEGORY_META[category] || {
              label: category.replace(/_/g, ' ').toUpperCase(),
              icon: '📌',
              color: 'text-slate-800',
              bg: 'bg-slate-50 border-slate-200',
            };

            return (
              <div
                key={category}
                className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-2xs space-y-3"
              >
                <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
                  <span className="text-base">{meta.icon}</span>
                  <h4 className="text-xs font-bold text-slate-900 tracking-tight">
                    {meta.label}
                  </h4>
                  <span className="text-[10px] text-slate-400 font-medium ml-auto">
                    {items.length} item{items.length !== 1 ? 's' : ''}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {items.map((mem) => {
                    const isEditing = editingId === mem.id;
                    const isDeleting = deletingId === mem.id;
                    const keyTitle = mem.key.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());

                    return (
                      <div
                        key={mem.id}
                        className="p-3 rounded-xl border border-slate-200/80 bg-slate-50/50 hover:bg-slate-50 transition-colors flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                              {keyTitle}
                            </span>
                            {isEditing ? (
                              <div className="flex items-center gap-1 mt-1">
                                <input
                                  type="text"
                                  value={editValue}
                                  onChange={(e) => setEditValue(e.target.value)}
                                  className="text-xs p-1.5 border border-forest-600 rounded-lg bg-white w-full focus:outline-none"
                                  autoFocus
                                />
                                <button
                                  onClick={() => handleSaveEdit(mem)}
                                  className="p-1.5 bg-forest-800 text-white rounded-lg hover:bg-forest-900"
                                  title="Save"
                                >
                                  <Check className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => setEditingId(null)}
                                  className="p-1.5 text-slate-500 hover:text-slate-800"
                                  title="Cancel"
                                >
                                  <X className="w-3 h-3" />
                                </button>
                              </div>
                            ) : (
                              <div className="text-xs font-semibold text-slate-900 mt-0.5 leading-relaxed">
                                {mem.value}
                              </div>
                            )}
                          </div>

                          {!isEditing && (
                            <div className="flex items-center gap-1 shrink-0">
                              {isDeleting ? (
                                <div className="flex items-center gap-1 bg-red-50 p-1 rounded border border-red-200 text-[10px]">
                                  <button
                                    onClick={() => handleDelete(mem.id)}
                                    className="text-red-700 hover:underline font-bold"
                                  >
                                    Delete
                                  </button>
                                  <button
                                    onClick={() => setDeletingId(null)}
                                    className="text-slate-500 hover:text-slate-700"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <button
                                    onClick={() => startEditing(mem)}
                                    className="p-1 text-slate-400 hover:text-forest-800 rounded transition-colors"
                                    title="Edit this detail"
                                  >
                                    <Edit2 className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    onClick={() => setDeletingId(mem.id)}
                                    className="p-1 text-slate-400 hover:text-red-600 rounded transition-colors"
                                    title="Forget this detail"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center justify-between text-[9px] text-slate-400 pt-1 border-t border-slate-100">
                          <span className="flex items-center gap-1 text-emerald-700">
                            <ShieldCheck className="w-3 h-3" />
                            <span>{mem.verification_status.replace('_', ' ')}</span>
                          </span>
                          <span>
                            {mem.updated_at
                              ? new Date(mem.updated_at).toLocaleDateString([], {
                                  month: 'short',
                                  day: 'numeric',
                                })
                              : ''}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
