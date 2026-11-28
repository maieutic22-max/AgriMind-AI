import React, { useState, useEffect } from 'react';
import { X, Flame, AlertCircle } from 'lucide-react';
import { InventoryItem, StockConsumeRequest } from './types';
import { inventoryApi } from './inventoryApi';

interface ConsumeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  items: InventoryItem[];
  preselectedItemId?: string | null;
}

const ACTIVITIES = [
  'Fertilizer Application',
  'Pesticide Spraying',
  'Fungicide Spraying',
  'Sowing / Planting',
  'Weeding & Herbicide Spraying',
  'Soil Preparation & Liming',
  'Machinery Maintenance',
  'Harvesting & Packaging',
  'Other Field Activity',
];

export const ConsumeModal: React.FC<ConsumeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  items,
  preselectedItemId,
}) => {
  const [selectedItemId, setSelectedItemId] = useState<string>(preselectedItemId || (items[0]?.id || ''));
  const [quantity, setQuantity] = useState<number | ''>('');
  const [activityType, setActivityType] = useState('Fertilizer Application');
  const [cropName, setCropName] = useState('Tomato');
  const [plotId, setPlotId] = useState('Plot A1 - North Field');
  const [reason, setReason] = useState('Scheduled Field Application');
  const [notes, setNotes] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedItemId) {
      setSelectedItemId(preselectedItemId);
    } else if (items.length > 0 && !selectedItemId) {
      setSelectedItemId(items[0].id);
    }
  }, [preselectedItemId, items]);

  if (!isOpen) return null;

  const currentItem = items.find((i) => i.id === selectedItemId);
  const availableStock = currentItem ? currentItem.available_quantity : 0;
  const unit = currentItem ? currentItem.unit : 'unit';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      setError('Please select an item from inventory.');
      return;
    }
    if (!quantity || Number(quantity) <= 0) {
      setError('Quantity to consume must be greater than zero.');
      return;
    }
    if (Number(quantity) > availableStock) {
      setError(`Cannot consume ${quantity} ${unit}. Available stock is only ${availableStock} ${unit}.`);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: StockConsumeRequest = {
        item_id: selectedItemId,
        quantity: Number(quantity),
        activity_type: activityType,
        crop_name: cropName.trim() || undefined,
        plot_id: plotId.trim() || undefined,
        reason: reason.trim() || undefined,
        notes: notes.trim() || undefined,
      };

      await inventoryApi.recordConsumption(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to record consumption';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 my-8 border border-slate-100">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center">
              <Flame className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800">Record Field Usage</h2>
              <p className="text-xs text-slate-500">Log inputs consumed in farming activities</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 rounded-lg hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mt-4 p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Select Inventory Item *</label>
            <select
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.category}) — Available: {i.available_quantity} {i.unit} (Total: {i.quantity} {i.unit})
                </option>
              ))}
            </select>
            {currentItem && (
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg">
                <span>Available Stock: <strong className="text-slate-800">{currentItem.available_quantity} {currentItem.unit}</strong></span>
                <span>Storage: {currentItem.storage_location || 'Barn'}</span>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Quantity to Use * ({unit})</label>
              <input
                type="number"
                step="any"
                min="0.01"
                max={availableStock}
                required
                placeholder={`Max ${availableStock}`}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Activity Type *</label>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 bg-white"
              >
                {ACTIVITIES.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Target Crop</label>
              <input
                type="text"
                placeholder="e.g. Tomato, Maize, Paddy"
                value={cropName}
                onChange={(e) => setCropName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Field / Plot</label>
              <input
                type="text"
                placeholder="e.g. Plot A - North"
                value={plotId}
                onChange={(e) => setPlotId(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Reason / Observation</label>
            <input
              type="text"
              placeholder="e.g. Top dressing at vegetative stage"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Notes / Field Remarks</label>
            <input
              type="text"
              placeholder="e.g. Weather dry, applied along drip lines"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-bold text-slate-600 hover:bg-slate-100 rounded-xl transition-all"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-xl transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading ? 'Deducting...' : 'Deduct from Stock'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
