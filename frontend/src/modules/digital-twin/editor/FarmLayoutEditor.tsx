import React, { useState, useCallback } from 'react';
import {
  Grid,
  RotateCw,
  Trash2,
  Copy,
  Plus,
  Save,
  RotateCcw,
  Undo2,
  Redo2,
  Eye,
  Building2,
  TreePine,
  Droplets,
  Tractor,
  Fence,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { PlacedAsset, Plot, SpatialValidationResult } from '../../../types';

interface FarmLayoutEditorProps {
  plots: Plot[];
  placedAssets: PlacedAsset[];
  selectedPlotId: string | null;
  selectedAssetId: string | null;
  onSelectPlot: (plot: Plot | null) => void;
  onSelectAsset: (asset: PlacedAsset | null) => void;
  onChangePlots: (plots: Plot[]) => void;
  onChangeAssets: (assets: PlacedAsset[]) => void;
  onSaveLayout: () => Promise<void>;
  onResetLayout: () => Promise<void>;
  onAutoArrangeLayout?: () => Promise<void>;
  isSaving?: boolean;
  validationResult: SpatialValidationResult;
  onSwitchCameraPreset: (preset: 'top' | 'overview') => void;
  isEditorOpen: boolean;
  onCloseEditor: () => void;
}

const ASSET_LIBRARY = [
  { type: 'farmhouse', name: 'Kisan Bhavan', category: 'Structures', icon: Building2 },
  { type: 'equipment_shed', name: 'Machinery Shed', category: 'Structures', icon: Tractor },
  { type: 'storage_building', name: 'Storage Godown', category: 'Structures', icon: Building2 },
  { type: 'water_tank', name: 'Elevated Water Tank', category: 'Irrigation', icon: Droplets },
  { type: 'borewell', name: 'Borewell & Pump', category: 'Irrigation', icon: Droplets },
  { type: 'pump', name: 'Irrigation Pump', category: 'Irrigation', icon: Droplets },
  { type: 'pipeline', name: 'Pipeline Segment', category: 'Irrigation', icon: Droplets },
  { type: 'tree_coconut', name: 'Coconut Palm', category: 'Vegetation', icon: TreePine },
  { type: 'tree_neem', name: 'Neem Tree', category: 'Vegetation', icon: TreePine },
  { type: 'tree_mango', name: 'Mango Tree', category: 'Vegetation', icon: TreePine },
  { type: 'fence', name: 'Perimeter Fence', category: 'Access', icon: Fence },
  { type: 'road', name: 'Dirt Road', category: 'Access', icon: Grid },
  { type: 'equipment_parking', name: 'Tractor Parking', category: 'Access', icon: Tractor },
];

const CROP_VARIETIES = [
  'Maize',
  'Rice',
  'Wheat',
  'Cotton',
  'Sugarcane',
  'Groundnut',
  'Soybean',
  'Tomato',
];

export const FarmLayoutEditor: React.FC<FarmLayoutEditorProps> = ({
  plots,
  placedAssets,
  selectedPlotId,
  selectedAssetId,
  onSelectPlot,
  onSelectAsset,
  onChangePlots,
  onChangeAssets,
  onSaveLayout,
  onResetLayout,
  onAutoArrangeLayout,
  isSaving = false,
  validationResult,
  onSwitchCameraPreset,
  isEditorOpen,
  onCloseEditor,
}) => {
  // History stack for Undo / Redo
  const [history, setHistory] = useState<{ plots: Plot[]; assets: PlacedAsset[] }[]>([]);
  const [historyIndex, setHistoryIndex] = useState<number>(-1);

  // Snapping setting
  const [snapGrid, setSnapGrid] = useState<number>(1.0); // 1m, 0.5m, 0 (free)
  const [activeTab, setActiveTab] = useState<'inspector' | 'library' | 'validation'>('inspector');
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [showAutoArrangeConfirm, setShowAutoArrangeConfirm] = useState(false);

  // Push state to history
  const recordHistory = useCallback(
    (newPlots: Plot[], newAssets: PlacedAsset[]) => {
      setHistory((prev) => {
        const sliced = prev.slice(0, historyIndex + 1);
        return [...sliced, { plots: newPlots, assets: newAssets }];
      });
      setHistoryIndex((prev) => prev + 1);
    },
    [historyIndex]
  );

  const handleUndo = () => {
    if (historyIndex > 0) {
      const target = history[historyIndex - 1];
      onChangePlots(target.plots);
      onChangeAssets(target.assets);
      setHistoryIndex(historyIndex - 1);
    }
  };

  const handleRedo = () => {
    if (historyIndex < history.length - 1) {
      const target = history[historyIndex + 1];
      onChangePlots(target.plots);
      onChangeAssets(target.assets);
      setHistoryIndex(historyIndex + 1);
    }
  };

  const selectedPlot = plots.find((p) => p.id === selectedPlotId) || null;
  const selectedAsset = placedAssets.find((a) => a.id === selectedAssetId) || null;

  // Add Asset from Library
  const handleAddAsset = (type: string, name: string) => {
    const newAsset: PlacedAsset = {
      id: `${type}_${Date.now()}`,
      type,
      name,
      position: [0, 0, 0],
      rotation: 0,
      scale: 1.0,
      metadata: {},
    };
    const nextAssets = [...placedAssets, newAsset];
    onChangeAssets(nextAssets);
    onSelectAsset(newAsset);
    onSelectPlot(null);
    recordHistory(plots, nextAssets);
  };

  // Add Field
  const handleCreateField = () => {
    const nextIndex = plots.length + 1;
    const cropName = CROP_VARIETIES[(plots.length) % CROP_VARIETIES.length];
    const newPlot: Plot = {
      id: `custom_plot_${Date.now()}`,
      farm_id: plots[0]?.farm_id || 'active_farm',
      name: `Field ${nextIndex} (${cropName})`,
      area_acres: 1.5,
      crop_type: cropName,
      crop_variety: 'Hybrid Variety',
      planting_date: new Date().toISOString().split('T')[0],
      irrigation_type: 'Drip Irrigation',
      rotation_deg: 0,
      row_spacing_m: 0.8,
      row_direction_deg: 0,
      status: 'ACTIVE',
      polygon_coords: [
        [-6, -5],
        [6, -5],
        [6, 5],
        [-6, 5],
      ],
    };
    const nextPlots = [...plots, newPlot];
    onChangePlots(nextPlots);
    onSelectPlot(newPlot);
    onSelectAsset(null);
    recordHistory(nextPlots, placedAssets);
  };

  // Duplicate Selected Field
  const handleDuplicateField = () => {
    if (!selectedPlot) return;
    const duplicated: Plot = {
      ...selectedPlot,
      id: `plot_dup_${Date.now()}`,
      name: `${selectedPlot.name} (Copy)`,
      polygon_coords: Array.isArray(selectedPlot.polygon_coords)
        ? (selectedPlot.polygon_coords as number[][]).map(([x, z]) => [x + 5, z + 5])
        : selectedPlot.polygon_coords,
    };
    const nextPlots = [...plots, duplicated];
    onChangePlots(nextPlots);
    onSelectPlot(duplicated);
    recordHistory(nextPlots, placedAssets);
  };

  // Delete Selected Field
  const handleDeleteField = () => {
    if (!selectedPlot) return;
    const nextPlots = plots.filter((p) => p.id !== selectedPlot.id);
    onChangePlots(nextPlots);
    onSelectPlot(null);
    recordHistory(nextPlots, placedAssets);
  };

  // Delete Selected Asset
  const handleDeleteAsset = () => {
    if (!selectedAsset) return;
    const nextAssets = placedAssets.filter((a) => a.id !== selectedAsset.id);
    onChangeAssets(nextAssets);
    onSelectAsset(null);
    recordHistory(plots, nextAssets);
  };

  // Rotate selected entity 90 deg
  const handleRotate90 = () => {
    if (selectedPlot) {
      const curRot = Number(selectedPlot.rotation_deg || 0);
      const nextRot = (curRot + 90) % 360;
      const updatedPlots = plots.map((p) =>
        p.id === selectedPlot.id ? { ...p, rotation_deg: nextRot } : p
      );
      onChangePlots(updatedPlots);
      recordHistory(updatedPlots, placedAssets);
    } else if (selectedAsset) {
      const curRot = typeof selectedAsset.rotation === 'number' ? selectedAsset.rotation : 0;
      const nextRot = (curRot + 90) % 360;
      const updatedAssets = placedAssets.map((a) =>
        a.id === selectedAsset.id ? { ...a, rotation: nextRot } : a
      );
      onChangeAssets(updatedAssets);
      recordHistory(plots, updatedAssets);
    }
  };

  if (!isEditorOpen) return null;

  return (
    <div className="absolute inset-y-0 right-0 w-96 bg-slate-900/95 backdrop-blur-xl border-l border-white/10 text-white z-30 flex flex-col shadow-2xl">
      {/* Top Toolbar */}
      <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-950/60">
        <div>
          <div className="text-sm font-bold flex items-center gap-2">
            <Grid className="w-4 h-4 text-emerald-400" /> Farm Layout Editor
          </div>
          <div className="text-[11px] text-slate-400">
            {validationResult.is_valid ? (
              <span className="text-emerald-400 flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" /> Valid Layout
              </span>
            ) : (
              <span className="text-rose-400 flex items-center gap-1">
                <AlertTriangle className="w-3 h-3" /> {validationResult.errors.length} Conflict(s)
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={onCloseEditor}
          className="text-slate-400 hover:text-white px-2 py-1 text-xs rounded-lg hover:bg-white/10"
        >
          Close
        </button>
      </div>

      {/* Editor Action Shortcuts */}
      <div className="px-4 py-2 border-b border-white/10 flex items-center justify-between text-xs bg-slate-900/50">
        <div className="flex items-center gap-1">
          <button
            type="button"
            title="Top-down 2D Editing View"
            onClick={() => onSwitchCameraPreset('top')}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-slate-300"
          >
            <Eye className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Undo"
            disabled={historyIndex <= 0}
            onClick={handleUndo}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30"
          >
            <Undo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Redo"
            disabled={historyIndex >= history.length - 1}
            onClick={handleRedo}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30"
          >
            <Redo2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Rotate 90 degrees"
            onClick={handleRotate90}
            disabled={!selectedPlot && !selectedAsset}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 disabled:opacity-30"
          >
            <RotateCw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Snap Setting */}
        <div className="flex items-center gap-1.5 text-[11px]">
          <span className="text-slate-400">Snap:</span>
          <select
            value={snapGrid}
            onChange={(e) => setSnapGrid(Number(e.target.value))}
            className="bg-slate-800 border border-slate-700 rounded px-1.5 py-0.5 text-xs text-white"
          >
            <option value="1">1.0 m</option>
            <option value="0.5">0.5 m</option>
            <option value="0">Free</option>
          </select>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-white/10 text-xs">
        <button
          type="button"
          onClick={() => setActiveTab('inspector')}
          className={`flex-1 py-2 font-medium text-center border-b-2 transition-all ${
            activeTab === 'inspector'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          Selected Object
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('library')}
          className={`flex-1 py-2 font-medium text-center border-b-2 transition-all ${
            activeTab === 'library'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          Add Assets
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('validation')}
          className={`flex-1 py-2 font-medium text-center border-b-2 transition-all ${
            activeTab === 'validation'
              ? 'border-emerald-500 text-emerald-400 bg-emerald-500/10'
              : 'border-transparent text-slate-400 hover:text-white'
          }`}
        >
          Validation ({validationResult.errors.length})
        </button>
      </div>

      {/* Tab Contents */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
        {/* TAB 1: INSPECTOR */}
        {activeTab === 'inspector' && (
          <div className="space-y-4">
            {selectedPlot ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-emerald-400 uppercase tracking-wider text-[10px]">
                    Cultivated Field
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleDuplicateField}
                      title="Duplicate Field"
                      className="p-1 rounded bg-white/10 hover:bg-white/20"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={handleDeleteField}
                      title="Delete Field"
                      className="p-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/40"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Field Name</label>
                  <input
                    type="text"
                    value={selectedPlot.name}
                    onChange={(e) => {
                      const updated = plots.map((p) =>
                        p.id === selectedPlot.id ? { ...p, name: e.target.value } : p
                      );
                      onChangePlots(updated);
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Crop Variety</label>
                    <select
                      value={selectedPlot.crop_type || 'Maize'}
                      onChange={(e) => {
                        const updated = plots.map((p) =>
                          p.id === selectedPlot.id ? { ...p, crop_type: e.target.value } : p
                        );
                        onChangePlots(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-white"
                    >
                      {CROP_VARIETIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Area (Acres)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.1"
                      value={selectedPlot.area_acres || 1}
                      onChange={(e) => {
                        const updated = plots.map((p) =>
                          p.id === selectedPlot.id ? { ...p, area_acres: parseFloat(e.target.value) } : p
                        );
                        onChangePlots(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Row Spacing (m)</label>
                    <input
                      type="number"
                      step="0.1"
                      min="0.3"
                      max="2.5"
                      value={selectedPlot.row_spacing_m ?? 0.8}
                      onChange={(e) => {
                        const updated = plots.map((p) =>
                          p.id === selectedPlot.id
                            ? { ...p, row_spacing_m: parseFloat(e.target.value) }
                            : p
                        );
                        onChangePlots(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Orientation (°)</label>
                    <input
                      type="number"
                      min="0"
                      max="360"
                      value={selectedPlot.rotation_deg ?? 0}
                      onChange={(e) => {
                        const updated = plots.map((p) =>
                          p.id === selectedPlot.id
                            ? { ...p, rotation_deg: parseFloat(e.target.value) }
                            : p
                        );
                        onChangePlots(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Irrigation Method</label>
                  <select
                    value={selectedPlot.irrigation_type || 'Drip Irrigation'}
                    onChange={(e) => {
                      const updated = plots.map((p) =>
                        p.id === selectedPlot.id ? { ...p, irrigation_type: e.target.value } : p
                      );
                      onChangePlots(updated);
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-2 py-1.5 text-white"
                  >
                    <option value="Drip Irrigation">Drip Irrigation</option>
                    <option value="Sprinkler">Sprinkler</option>
                    <option value="Canal Furrow">Canal Furrow</option>
                    <option value="Rainfed (Dryland)">Rainfed (Dryland)</option>
                  </select>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Sowing Date</label>
                  <input
                    type="date"
                    value={
                      selectedPlot.planting_date
                        ? selectedPlot.planting_date.split('T')[0]
                        : '2026-01-01'
                    }
                    onChange={(e) => {
                      const updated = plots.map((p) =>
                        p.id === selectedPlot.id ? { ...p, planting_date: e.target.value } : p
                      );
                      onChangePlots(updated);
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  />
                </div>
              </div>
            ) : selectedAsset ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-amber-400 uppercase tracking-wider text-[10px]">
                    Farm Infrastructure Asset
                  </span>
                  <button
                    type="button"
                    onClick={handleDeleteAsset}
                    title="Remove Asset"
                    className="p-1 rounded bg-rose-500/20 text-rose-300 hover:bg-rose-500/40"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Asset Name</label>
                  <input
                    type="text"
                    value={selectedAsset.name || selectedAsset.type}
                    onChange={(e) => {
                      const updated = placedAssets.map((a) =>
                        a.id === selectedAsset.id ? { ...a, name: e.target.value } : a
                      );
                      onChangeAssets(updated);
                    }}
                    className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-slate-400 block mb-1">Position X (m)</label>
                    <input
                      type="number"
                      step={snapGrid || 0.5}
                      value={selectedAsset.position[0] || 0}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        const updated = placedAssets.map((a) =>
                          a.id === selectedAsset.id
                            ? {
                                ...a,
                                position: [val, a.position[1] || 0, a.position[2] || 0] as [
                                  number,
                                  number,
                                  number
                                ],
                              }
                            : a
                        );
                        onChangeAssets(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                  <div>
                    <label className="text-slate-400 block mb-1">Position Z (m)</label>
                    <input
                      type="number"
                      step={snapGrid || 0.5}
                      value={
                        selectedAsset.position.length > 2
                          ? selectedAsset.position[2]
                          : selectedAsset.position[1] || 0
                      }
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        const updated = placedAssets.map((a) =>
                          a.id === selectedAsset.id
                            ? {
                                ...a,
                                position: [a.position[0] || 0, a.position[1] || 0, val] as [
                                  number,
                                  number,
                                  number
                                ],
                              }
                            : a
                        );
                        onChangeAssets(updated);
                      }}
                      className="w-full bg-slate-800 border border-slate-700 rounded px-2.5 py-1.5 text-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="text-slate-400 block mb-1">Rotation (°)</label>
                  <input
                    type="range"
                    min="0"
                    max="360"
                    step="5"
                    value={
                      typeof selectedAsset.rotation === 'number' ? selectedAsset.rotation : 0
                    }
                    onChange={(e) => {
                      const val = parseFloat(e.target.value);
                      const updated = placedAssets.map((a) =>
                        a.id === selectedAsset.id ? { ...a, rotation: val } : a
                      );
                      onChangeAssets(updated);
                    }}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                </div>
              </div>
            ) : (
              <div className="text-center py-10 text-slate-400 space-y-3">
                <HelpCircle className="w-8 h-8 mx-auto text-slate-500" />
                <p>Click any field or infrastructure asset on the 3D ground plane to edit it.</p>
                <button
                  type="button"
                  onClick={handleCreateField}
                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold inline-flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> Create New Field
                </button>
              </div>
            )}
          </div>
        )}

        {/* TAB 2: ASSET LIBRARY */}
        {activeTab === 'library' && (
          <div className="space-y-3">
            <button
              type="button"
              onClick={handleCreateField}
              className="w-full py-2 px-3 rounded-lg bg-emerald-600/80 hover:bg-emerald-500 text-white font-bold flex items-center justify-center gap-2 border border-emerald-400/30 mb-4"
            >
              <Plus className="w-4 h-4" /> Add Cultivated Field
            </button>

            <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
              Asset Placement Library
            </div>

            <div className="grid grid-cols-2 gap-2">
              {ASSET_LIBRARY.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    type="button"
                    onClick={() => handleAddAsset(item.type, item.name)}
                    className="p-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700/80 border border-white/5 hover:border-emerald-500/50 flex flex-col items-center gap-1.5 text-center transition-all text-slate-200"
                  >
                    <Icon className="w-5 h-5 text-emerald-400" />
                    <span className="text-[11px] font-medium">{item.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 3: VALIDATION */}
        {activeTab === 'validation' && (
          <div className="space-y-3">
            <div
              className={`p-3 rounded-xl border flex items-start gap-2.5 ${
                validationResult.is_valid
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
              }`}
            >
              {validationResult.is_valid ? (
                <CheckCircle2 className="w-4 h-4 mt-0.5 text-emerald-400 shrink-0" />
              ) : (
                <XCircle className="w-4 h-4 mt-0.5 text-rose-400 shrink-0" />
              )}
              <div>
                <div className="font-bold">
                  {validationResult.is_valid
                    ? 'Layout Spatial Integrity Verified'
                    : 'Spatial Conflicts Detected'}
                </div>
                <div className="text-[11px] text-slate-300 mt-0.5">
                  {validationResult.is_valid
                    ? 'All fields, trees, and buildings satisfy boundaries, clearance rules, and agricultural separation.'
                    : `${validationResult.errors.length} issue(s) must be resolved before persisting layout.`}
                </div>
              </div>
            </div>

            {validationResult.errors.length > 0 && (
              <div className="space-y-2">
                {validationResult.errors.map((err, i) => (
                  <div
                    key={i}
                    className="p-2.5 rounded-lg bg-slate-800/80 border border-rose-500/20 text-[11px] text-slate-300 space-y-1"
                  >
                    <div className="font-semibold text-rose-400 flex items-center gap-1">
                      <AlertTriangle className="w-3 h-3" /> {err.code}
                    </div>
                    <div>{err.message}</div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Footer Controls: Save, Auto-Arrange & Reset */}
      <div className="p-4 border-t border-white/10 bg-slate-950/80 space-y-2">
        <button
          type="button"
          onClick={onSaveLayout}
          disabled={isSaving || !validationResult.is_valid}
          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-700 disabled:opacity-50 text-white font-bold flex items-center justify-center gap-2 shadow-lg transition-all"
        >
          <Save className="w-4 h-4" />
          {isSaving ? 'Persisting Layout...' : 'Save Layout to PostgreSQL'}
        </button>

        {onAutoArrangeLayout && (
          <button
            type="button"
            onClick={() => setShowAutoArrangeConfirm(true)}
            className="w-full py-2 rounded-lg bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-300 hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-400" /> Auto-Arrange / Regenerate Fields
          </button>
        )}

        <button
          type="button"
          onClick={() => setShowResetConfirm(true)}
          className="w-full py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-xs flex items-center justify-center gap-1.5 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" /> Reset Default Layout
        </button>
      </div>

      {/* Auto-Arrange Confirmation Dialog */}
      {showAutoArrangeConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/15 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-400" /> Auto-Arrange Fields?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will automatically arrange all fields into non-overlapping, area-proportional
              agricultural bays that respect farm roads and perimeter fences, while preserving all crop
              varieties, sowing dates, and infrastructure.
            </p>
            <div className="flex items-center gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowAutoArrangeConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowAutoArrangeConfirm(false);
                  if (onAutoArrangeLayout) await onAutoArrangeLayout();
                }}
                className="px-4 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-xs font-bold text-white"
              >
                Auto-Arrange
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reset Confirmation Dialog */}
      {showResetConfirm && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-white/15 rounded-2xl p-6 max-w-sm w-full space-y-4 shadow-2xl">
            <h3 className="text-base font-bold text-white flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-amber-400" /> Reset Farm Layout?
            </h3>
            <p className="text-xs text-slate-300 leading-relaxed">
              This will reset all field placements, buildings, trees, and roads back to the standard
              default Indian farm layout. Custom positions will be overwritten.
            </p>
            <div className="flex items-center gap-3 justify-end pt-2">
              <button
                type="button"
                onClick={() => setShowResetConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-xs text-white"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  setShowResetConfirm(false);
                  await onResetLayout();
                }}
                className="px-4 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-bold text-white"
              >
                Confirm Reset
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
