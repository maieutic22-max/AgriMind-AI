import React, { useState } from 'react';
import { X, ShoppingCart, CheckCircle2, AlertCircle } from 'lucide-react';
import { InventoryCategory, StockPurchaseRequest } from './types';
import { inventoryApi } from './inventoryApi';

interface PurchaseModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
}

const CATEGORIES: InventoryCategory[] = [
  'Fertilizers',
  'Seeds',
  'Pesticides',
  'Fungicides',
  'Herbicides',
  'Soil Amendments',
  'Animal Feed',
  'Fuel & Lubricants',
  'Irrigation Supplies',
  'Tools & Spares',
  'Harvesting Supplies',
  'Other',
];

const COMMON_UNITS = ['kg', 'liter', 'bag', 'packet', 'quintal', 'bottle', 'meter', 'can'];

export const PurchaseModal: React.FC<PurchaseModalProps> = ({ isOpen, onClose, onSuccess }) => {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<InventoryCategory>('Fertilizers');
  const [quantity, setQuantity] = useState<number | ''>('');
  const [unit, setUnit] = useState('kg');
  const [purchasePrice, setPurchasePrice] = useState<number | ''>('');
  const [minThreshold, setMinThreshold] = useState<number | ''>(5);
  const [supplier, setSupplier] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(new Date().toISOString().split('T')[0]);
  const [expiryDate, setExpiryDate] = useState('');
  const [batchNumber, setBatchNumber] = useState('');
  const [storageLocation, setStorageLocation] = useState('Central Barn Shed');
  const [description, setDescription] = useState('');
  const [syncToFinance, setSyncToFinance] = useState(true);
  const [paymentMode, setPaymentMode] = useState('UPI');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please provide an item or brand name.');
      return;
    }
    if (!quantity || Number(quantity) <= 0) {
      setError('Quantity must be a positive number.');
      return;
    }
    if (!unit.trim()) {
      setError('Please specify a unit (e.g. kg, liter, bag).');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const payload: StockPurchaseRequest = {
        name: name.trim(),
        category,
        quantity: Number(quantity),
        unit: unit.trim().toLowerCase(),
        min_threshold: minThreshold !== '' ? Number(minThreshold) : 5,
        purchase_price: purchasePrice !== '' ? Number(purchasePrice) : 0,
        supplier: supplier.trim() || undefined,
        purchase_date: purchaseDate || undefined,
        expiry_date: expiryDate || undefined,
        batch_number: batchNumber.trim() || undefined,
        storage_location: storageLocation.trim() || undefined,
        description: description.trim() || undefined,
        sync_to_finance: syncToFinance,
        payment_mode: syncToFinance ? paymentMode : undefined,
      };

      await inventoryApi.recordPurchase(payload);
      onSuccess();
      onClose();
    } catch (err: any) {
      const msg = err.response?.data?.detail || err.message || 'Failed to record purchase';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  const calculatedTotal = (Number(quantity) || 0) * (Number(purchasePrice) || 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm overflow-y-auto">
      <div className="bg-white rounded-2xl shadow-2xl max-w-2xl w-full p-6 my-8 border border-slate-100 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between pb-4 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <ShoppingCart className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-800">Record Input Purchase</h2>
              <p className="text-xs text-slate-500">Add agricultural supplies to centralized farm storage</p>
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
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Item / Product Name *</label>
              <input
                type="text"
                required
                placeholder="e.g. IFFCO Neem Coated Urea"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Category *</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as InventoryCategory)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500 bg-white"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Quantity *</label>
              <input
                type="number"
                step="any"
                min="0.01"
                required
                placeholder="e.g. 50"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Unit of Measure *</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  required
                  placeholder="kg, liter, bag"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
              <div className="flex gap-1 mt-1 flex-wrap">
                {COMMON_UNITS.slice(0, 4).map((u) => (
                  <button
                    key={u}
                    type="button"
                    onClick={() => setUnit(u)}
                    className={`text-[10px] px-1.5 py-0.5 rounded border ${
                      unit.toLowerCase() === u ? 'bg-emerald-50 border-emerald-400 text-emerald-700 font-bold' : 'border-slate-200 text-slate-500'
                    }`}
                  >
                    {u}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Purchase Price / Unit (₹)</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="e.g. 300"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
              {calculatedTotal > 0 && (
                <p className="text-[10px] text-emerald-700 font-bold mt-1">Total: ₹{calculatedTotal.toLocaleString('en-IN')}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Supplier / Agri Kendra</label>
              <input
                type="text"
                placeholder="e.g. Kisan Seva Kendra"
                value={supplier}
                onChange={(e) => setSupplier(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Storage Location</label>
              <input
                type="text"
                placeholder="e.g. Shed A - Row 2"
                value={storageLocation}
                onChange={(e) => setStorageLocation(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Expiry Date (Optional)</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Low-Stock Alert Level</label>
              <input
                type="number"
                step="any"
                min="0"
                placeholder="5"
                value={minThreshold}
                onChange={(e) => setMinThreshold(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Batch / Lot Number</label>
              <input
                type="text"
                placeholder="e.g. BATCH-2026-X01"
                value={batchNumber}
                onChange={(e) => setBatchNumber(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Description / Notes</label>
              <input
                type="text"
                placeholder="e.g. Subsidized batch from cooperative"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
              />
            </div>
          </div>

          {/* Finance Integration Sync Checkbox */}
          <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200/80 space-y-2">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={syncToFinance}
                onChange={(e) => setSyncToFinance(e.target.checked)}
                className="w-4 h-4 text-emerald-600 rounded focus:ring-emerald-500"
              />
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                Synchronize Purchase into Farm Finance Expenses automatically
              </span>
            </label>
            <p className="text-[10px] text-slate-600 pl-6">
              Ensures single-entry accounting. Recorded once, reflected across Smart Inventory and Finance without duplicates.
            </p>

            {syncToFinance && (
              <div className="pl-6 pt-1 flex items-center gap-4">
                <span className="text-xs font-bold text-slate-700">Payment Mode:</span>
                {['UPI', 'Cash', 'Bank Transfer'].map((m) => (
                  <label key={m} className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                    <input
                      type="radio"
                      name="paymentMode"
                      value={m}
                      checked={paymentMode === m}
                      onChange={() => setPaymentMode(m)}
                      className="text-emerald-600 focus:ring-emerald-500"
                    />
                    <span>{m}</span>
                  </label>
                ))}
              </div>
            )}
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
              className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl transition-all shadow-sm flex items-center gap-1.5 disabled:opacity-50"
            >
              {loading ? 'Recording...' : 'Save Purchase to Inventory'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
