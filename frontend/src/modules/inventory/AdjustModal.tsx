import React, { useState, useEffect } from 'react';
import { X, SlidersHorizontal, AlertCircle } from 'lucide-react';
import { InventoryItem, StockAdjustRequest } from './types';
import { inventoryApi } from './inventoryApi';

interface AdjustModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  items: InventoryItem[];
  preselectedItemId?: string | null;
}

const REASONS = [
  'Physical Inventory Audit / Count Correction',
  'Spillage / Leakage during handling',
  'Damage / Rodent infestation',
  'Expired stock disposal',
  'Return to supplier / Dealer credit',
  'Unrecorded bonus / Free sample bag',
  'Measurement scale calibration adjustment',
  'Other audit reason',
];

export const AdjustModal: React.FC<AdjustModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  items,
  preselectedItemId,
}) => {
  const [selectedItemId, setSelectedItemId] = useState<string>(preselectedItemId || (items[0]?.id || ''));
  const [adjustmentType, setAdjustmentType] = useState<'ADD' | 'SUBTRACT' | 'SET_EXACT'>('ADD');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [reason, setReason] = useState(REASONS[0]);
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
  const currentQuantity = currentItem ? currentItem.quantity : 0;
  const unit = currentItem ? currentItem.unit : 'unit';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemId) {
      setError('Please select an item to adjust.');
      return;
    }
    if (quantity === '' || Number(quantity) < 0) {
      setError('Quantity must be zero or a positive number.');
      return;
    }
    if (adjustmentType === 'SUBTRACT' && Number(quantity) > currentQuantity) {
      setError(`Cannot subtract ${quantity} ${unit}. Current physical stock is only ${currentQuantity} ${unit}.`);
      return;
    }
    if (!reason.trim()) {
      setError('A mandatory audit reason is required for any manual stock adjustment.');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: StockAdjustRequest = {
        item_id: selectedItemId,
        adjustment_type: adjustmentType,
        quantity: Number(quantity),
        reason: reason.trim(),
        notes: notes.trim() || undefined,
      };

      await inventoryApi.adjustStock(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to adjust stock';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  let previewNewBalance = currentQuantity;
  if (quantity !== '') {
    if (adjustmentType === 'ADD') previewNewBalance = currentQuantity + Number(quantity);
    else if (adjustmentType === 'SUBTRACT') previewNewBalance = Math.max(0, currentQuantity - Number(quantity));
    else if (adjustmentType === 'SET_EXACT') previewNewBalance = Number(quantity);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-lg w-full p-6 my-8 border border-slate-100">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center">
              <SlidersHorizontal className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800">Stock Audit Adjustment</h2>
              <p className="text-xs text-slate-500">Correct physical inventory count with audit trail</p>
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
            <label className="block text-xs font-bold text-slate-700 mb-1">Select Item *</label>
            <select
              value={selectedItemId}
              onChange={(e) => setSelectedItemId(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
            >
              {items.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.name} ({i.category}) — Current Physical: {i.quantity} {i.unit}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Adjustment Action *</label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { type: 'ADD', label: '+ Add Stock' },
                { type: 'SUBTRACT', label: '- Deduct Stock' },
                { type: 'SET_EXACT', label: '= Set Exact Count' },
              ].map((btn) => (
                <button
                  key={btn.type}
                  type="button"
                  onClick={() => setAdjustmentType(btn.type as any)}
                  className={`py-2 text-xs font-bold rounded-xl border transition-all ${
                    adjustmentType === btn.type
                      ? 'bg-purple-600 border-purple-600 text-white shadow-sm'
                      : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              {adjustmentType === 'SET_EXACT' ? `New Total Stock Count (${unit}) *` : `Quantity to ${adjustmentType === 'ADD' ? 'Add' : 'Deduct'} (${unit}) *`}
            </label>
            <input
              type="number"
              step="any"
              min="0"
              required
              placeholder={adjustmentType === 'SET_EXACT' ? 'e.g. 45' : 'e.g. 5'}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value === '' ? '' : Number(e.target.value))}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
            />
          </div>

          <div className="p-3 bg-purple-50/70 rounded-xl border border-purple-100 flex items-center justify-between text-xs">
            <span className="text-slate-600 font-medium">Audit Calculation:</span>
            <span className="font-bold text-purple-900">
              {currentQuantity} {unit} ➔ <span className="underline">{previewNewBalance} {unit}</span>
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Audit Reason (Mandatory) *</label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500 bg-white"
            >
              {REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Auditor Notes</label>
            <input
              type="text"
              placeholder="e.g. Physical inventory counted after Kharif harvest"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-purple-500"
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
              className="px-5 py-2 text-xs font-bold text-white bg-purple-600 hover:bg-purple-700 rounded-xl transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading ? 'Adjusting...' : 'Record Stock Adjustment'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
