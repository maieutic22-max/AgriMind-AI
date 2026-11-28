import React, { useState } from 'react';
import {
  Package,
  AlertTriangle,
  TrendingDown,
  Plus,
  Flame,
  SlidersHorizontal,
  Search,
  DollarSign,
  Calendar,
  Layers,
} from 'lucide-react';
import {
  InventoryDashboard as IDashboard,
  InventoryItem,
  InventoryCategory,
} from './types';
import { PurchaseModal } from './PurchaseModal';
import { ConsumeModal } from './ConsumeModal';
import { AdjustModal } from './AdjustModal';

interface InventoryDashboardProps {
  dashboard: IDashboard | null;
  items: InventoryItem[];
  loading: boolean;
  onRefresh: () => void;
}

const CATEGORIES: (InventoryCategory | 'ALL')[] = [
  'ALL',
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

export const InventoryDashboard: React.FC<InventoryDashboardProps> = ({
  dashboard,
  items,
  loading,
  onRefresh,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<InventoryCategory | 'ALL'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LOW' | 'OUT' | 'EXPIRING'>('ALL');

  // Modals
  const [isPurchaseOpen, setIsPurchaseOpen] = useState(false);
  const [isConsumeOpen, setIsConsumeOpen] = useState(false);
  const [isAdjustOpen, setIsAdjustOpen] = useState(false);
  const [activeItemId, setActiveItemId] = useState<string | null>(null);

  // Filter items
  const filteredItems = items.filter((item) => {
    const matchesSearch =
      searchTerm.trim() === '' ||
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      (item.brand && item.brand.toLowerCase().includes(searchTerm.toLowerCase())) ||
      (item.supplier && item.supplier.toLowerCase().includes(searchTerm.toLowerCase()));

    const matchesCategory = selectedCategory === 'ALL' || item.category === selectedCategory;

    let matchesStatus = true;
    if (statusFilter === 'LOW') matchesStatus = item.is_low_stock && !item.is_out_of_stock;
    if (statusFilter === 'OUT') matchesStatus = item.is_out_of_stock;
    if (statusFilter === 'EXPIRING') matchesStatus = item.is_expiring_soon || item.is_expired;

    return matchesSearch && matchesCategory && matchesStatus;
  });

  const handleOpenConsume = (itemId?: string) => {
    setActiveItemId(itemId || null);
    setIsConsumeOpen(true);
  };

  const handleOpenAdjust = (itemId?: string) => {
    setActiveItemId(itemId || null);
    setIsAdjustOpen(true);
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Actions & Alerts */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 bg-gradient-to-r from-[#17301c] via-[#1e3e24] to-[#17301c] p-6 rounded-3xl text-white shadow-sm border border-emerald-800/60">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950/80 px-2.5 py-0.5 rounded-full border border-emerald-700/50">
              Centralized Source of Truth
            </span>
            <span className="text-xs text-emerald-200/80 font-medium">Smart Agricultural Inventory</span>
          </div>
          <h1 className="text-xl font-black text-white">Farm Storage & Input Management</h1>
          <p className="text-xs text-emerald-100/80 max-w-xl">
            Single-entry resource tracking synchronized with Farm Finances, Calendar Tasks, Field Consumptions, and Agricultural AI.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => setIsPurchaseOpen(true)}
            className="px-4 py-2.5 bg-emerald-400 hover:bg-emerald-300 text-slate-950 font-black text-xs rounded-xl transition-all shadow-md flex items-center gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>+ Record Purchase</span>
          </button>
          <button
            onClick={() => handleOpenConsume()}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all border border-white/10 flex items-center gap-1.5"
          >
            <Flame className="w-4 h-4 text-amber-400" />
            <span>Log Field Usage</span>
          </button>
          <button
            onClick={() => handleOpenAdjust()}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-bold text-xs rounded-xl transition-all border border-white/10 flex items-center gap-1.5"
          >
            <SlidersHorizontal className="w-4 h-4 text-purple-400" />
            <span>Audit Count</span>
          </button>
        </div>
      </div>

      {/* Active Alerts Banner if shortages or expiry detected */}
      {dashboard && dashboard.active_alerts && dashboard.active_alerts.length > 0 && (
        <div className="p-4 bg-amber-50 rounded-2xl border border-amber-200/90 text-xs text-amber-900 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-amber-950">
            <AlertTriangle className="w-4 h-4 text-amber-600" />
            <span>Inventory Attention Notices ({dashboard.active_alerts.length})</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-1 text-[11px]">
            {dashboard.active_alerts.slice(0, 4).map((alt, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                <span>{alt}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Total Items</span>
            <Package className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">{dashboard?.total_items || 0}</p>
          <p className="text-[10px] text-slate-500">Unique inputs registered</p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-1">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Valuation</span>
            <DollarSign className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-black text-slate-900">
            ₹{(dashboard?.total_inventory_valuation || 0).toLocaleString('en-IN')}
          </p>
          <p className="text-[10px] text-slate-500">Current store value</p>
        </div>

        <div
          onClick={() => setStatusFilter(statusFilter === 'LOW' ? 'ALL' : 'LOW')}
          className={`p-5 rounded-2xl border shadow-sm space-y-1 cursor-pointer transition-all ${
            (dashboard?.low_stock_count || 0) > 0
              ? 'bg-amber-50/50 border-amber-200 hover:border-amber-300'
              : 'bg-white border-slate-200/80'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700">Low Stock</span>
            <TrendingDown className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-black text-amber-900">{dashboard?.low_stock_count || 0}</p>
          <p className="text-[10px] text-amber-700">Below safety threshold</p>
        </div>

        <div
          onClick={() => setStatusFilter(statusFilter === 'EXPIRING' ? 'ALL' : 'EXPIRING')}
          className={`p-5 rounded-2xl border shadow-sm space-y-1 cursor-pointer transition-all ${
            (dashboard?.expiring_soon_count || 0) + (dashboard?.expired_count || 0) > 0
              ? 'bg-rose-50/50 border-rose-200 hover:border-rose-300'
              : 'bg-white border-slate-200/80'
          }`}
        >
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-[11px] font-bold uppercase tracking-wider text-rose-700">Expiring / Expired</span>
            <Calendar className="w-4 h-4 text-rose-600" />
          </div>
          <p className="text-2xl font-black text-rose-900">
            {(dashboard?.expiring_soon_count || 0) + (dashboard?.expired_count || 0)}
          </p>
          <p className="text-[10px] text-rose-700">Needs timely usage</p>
        </div>
      </div>

      {/* Comparable Unit Totals (STRICT: Totals by individual unit, never adding kg and liters) */}
      {dashboard && dashboard.comparable_unit_totals && dashboard.comparable_unit_totals.length > 0 && (
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-emerald-700" />
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider">
                Physical Stock by Unit of Measure
              </h3>
            </div>
            <span className="text-[10px] text-slate-500 font-medium">Distinct unit totals</span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
            {dashboard.comparable_unit_totals.map((u) => (
              <div key={u.unit} className="p-3 bg-slate-50 rounded-xl border border-slate-100 text-center">
                <span className="text-base font-black text-slate-900">{u.total_quantity}</span>
                <span className="text-xs text-emerald-700 font-bold ml-1">{u.unit}</span>
                <span className="block text-[10px] text-slate-400 uppercase tracking-wider mt-0.5">Physical Sum</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Filter and Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search by input name, brand, or supplier..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500"
            />
          </div>

          <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
            <button
              onClick={() => setStatusFilter('ALL')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                statusFilter === 'ALL'
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              All Items ({items.length})
            </button>
            <button
              onClick={() => setStatusFilter('LOW')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                statusFilter === 'LOW'
                  ? 'bg-amber-600 text-white'
                  : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
              }`}
            >
              Low Stock ({dashboard?.low_stock_count || 0})
            </button>
            <button
              onClick={() => setStatusFilter('OUT')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                statusFilter === 'OUT'
                  ? 'bg-red-600 text-white'
                  : 'bg-red-50 text-red-800 hover:bg-red-100'
              }`}
            >
              Out of Stock ({dashboard?.out_of_stock_count || 0})
            </button>
            <button
              onClick={() => setStatusFilter('EXPIRING')}
              className={`px-3 py-1.5 text-xs font-bold rounded-xl transition-all whitespace-nowrap ${
                statusFilter === 'EXPIRING'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
              }`}
            >
              Expiring Soon
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-2.5 py-1 text-[11px] font-bold rounded-lg transition-all whitespace-nowrap ${
                selectedCategory === cat
                  ? 'bg-emerald-600 text-white shadow-sm'
                  : 'bg-slate-50 border border-slate-200 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {/* Items Table / Cards */}
      {loading ? (
        <div className="p-12 text-center text-slate-400 text-xs">Loading smart inventory records...</div>
      ) : filteredItems.length === 0 ? (
        <div className="p-12 bg-white rounded-2xl border border-slate-200 text-center space-y-2">
          <Package className="w-8 h-8 text-slate-300 mx-auto" />
          <h4 className="text-sm font-bold text-slate-700">No inventory items matched your criteria</h4>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            Try adjusting your search or category filter, or click "Record Purchase" to add agricultural supplies.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="px-5 py-3">Item & Category</th>
                  <th className="px-4 py-3">Physical Stock</th>
                  <th className="px-4 py-3">Reserved / Available</th>
                  <th className="px-4 py-3">Valuation (₹)</th>
                  <th className="px-4 py-3">Location / Expiry</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredItems.map((item) => {
                  const isOut = item.is_out_of_stock;
                  const isLow = item.is_low_stock && !isOut;
                  const isExpiring = item.is_expiring_soon || item.is_expired;

                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-5 py-3.5">
                        <div className="font-black text-slate-800">{item.name}</div>
                        <div className="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5">
                          <span className="font-semibold text-emerald-700">{item.category}</span>
                          {item.supplier && <span>· {item.supplier}</span>}
                        </div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-black text-slate-900 text-sm">
                          {item.quantity} <span className="text-xs font-semibold text-slate-500">{item.unit}</span>
                        </div>
                        <div className="text-[10px] text-slate-400">Min: {item.min_threshold} {item.unit}</div>
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-800">
                          {item.available_quantity} <span className="text-[11px] text-emerald-700 font-semibold">avail</span>
                        </div>
                        {item.reserved_quantity > 0 && (
                          <div className="text-[10px] text-blue-600 font-medium">
                            {item.reserved_quantity} {item.unit} reserved for tasks
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <div className="font-bold text-slate-800">
                          ₹{item.total_cost.toLocaleString('en-IN')}
                        </div>
                        <div className="text-[10px] text-slate-400">
                          ₹{item.purchase_price}/{item.unit}
                        </div>
                      </td>

                      <td className="px-4 py-3.5 text-[11px] text-slate-600">
                        <div>{item.storage_location || 'Storage Barn'}</div>
                        {item.expiry_date && (
                          <div className={`text-[10px] font-semibold mt-0.5 ${item.is_expired ? 'text-red-600 font-bold' : item.is_expiring_soon ? 'text-amber-600' : 'text-slate-400'}`}>
                            {item.is_expired
                              ? 'Expired'
                              : item.days_to_expiry !== null
                              ? `Expires in ${item.days_to_expiry}d`
                              : item.expiry_date}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3.5">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isOut
                              ? 'bg-red-100 text-red-800'
                              : isLow
                              ? 'bg-amber-100 text-amber-800'
                              : isExpiring
                              ? 'bg-rose-100 text-rose-800'
                              : 'bg-emerald-100 text-emerald-800'
                          }`}
                        >
                          {isOut ? 'Out of Stock' : isLow ? 'Low Stock' : isExpiring ? 'Expiring Soon' : 'In Stock'}
                        </span>
                      </td>

                      <td className="px-5 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            onClick={() => handleOpenConsume(item.id)}
                            disabled={item.available_quantity <= 0}
                            className="px-2.5 py-1 text-[11px] font-bold text-amber-800 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-all disabled:opacity-40"
                            title="Log field usage"
                          >
                            Use
                          </button>
                          <button
                            onClick={() => handleOpenAdjust(item.id)}
                            className="px-2.5 py-1 text-[11px] font-bold text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-200 rounded-lg transition-all"
                            title="Audit count"
                          >
                            Adjust
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modals */}
      <PurchaseModal
        isOpen={isPurchaseOpen}
        onClose={() => setIsPurchaseOpen(false)}
        onSuccess={onRefresh}
      />

      <ConsumeModal
        isOpen={isConsumeOpen}
        onClose={() => setIsConsumeOpen(false)}
        onSuccess={onRefresh}
        items={items}
        preselectedItemId={activeItemId}
      />

      <AdjustModal
        isOpen={isAdjustOpen}
        onClose={() => setIsAdjustOpen(false)}
        onSuccess={onRefresh}
        items={items}
        preselectedItemId={activeItemId}
      />
    </div>
  );
};
