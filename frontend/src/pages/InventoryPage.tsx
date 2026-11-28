import React, { useState, useEffect } from 'react';
import {
  Package,
  Calendar,
  History,
  Box,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
} from 'lucide-react';
import { inventoryApi } from '../modules/inventory/inventoryApi';
import {
  InventoryDashboard as IDashboard,
  InventoryItem,
  InventoryTransaction,
  DigitalTwinInventoryAssessment,
} from '../modules/inventory/types';
import { InventoryDashboard } from '../modules/inventory/InventoryDashboard';
import { TasksManager } from '../modules/inventory/TasksManager';

export const InventoryPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'stock' | 'tasks' | 'ledger' | 'twin'>('stock');
  const [loading, setLoading] = useState(true);

  // Core Data
  const [dashboard, setDashboard] = useState<IDashboard | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [twinAssessment, setTwinAssessment] = useState<DigitalTwinInventoryAssessment | null>(null);

  const loadAllData = async () => {
    setLoading(true);
    try {
      const [dashData, itemsData, txData, twinData] = await Promise.all([
        inventoryApi.getDashboard(),
        inventoryApi.getItems(),
        inventoryApi.getTransactions(undefined, 50),
        inventoryApi.getDigitalTwinAssessment().catch(() => null),
      ]);

      setDashboard(dashData);
      setItems(itemsData);
      setTransactions(txData);
      setTwinAssessment(twinData);
    } catch (err) {
      console.error('Failed to load inventory data:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  return (
    <div className="space-y-6">
      {/* Module Navigation Tabs */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-1.5 overflow-x-auto">
          <button
            onClick={() => setActiveTab('stock')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'stock'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Package className="w-4 h-4" />
            <span>Smart Inventory</span>
          </button>

          <button
            onClick={() => setActiveTab('tasks')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'tasks'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Calendar className="w-4 h-4" />
            <span>Field Tasks & Allocations</span>
          </button>

          <button
            onClick={() => setActiveTab('ledger')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'ledger'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <History className="w-4 h-4" />
            <span>Audit Ledger & Traceability</span>
          </button>

          <button
            onClick={() => setActiveTab('twin')}
            className={`px-4 py-2 text-xs font-bold rounded-xl transition-all flex items-center gap-2 whitespace-nowrap ${
              activeTab === 'twin'
                ? 'bg-emerald-600 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>Digital Twin Readiness</span>
          </button>
        </div>

        <button
          onClick={loadAllData}
          disabled={loading}
          className="p-2 border border-slate-200 text-slate-600 hover:bg-slate-50 rounded-xl transition-all self-end sm:self-auto flex items-center gap-1 text-xs font-semibold"
          title="Refresh Inventory"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync</span>
        </button>
      </div>

      {/* Tab 1: Inventory & Stock */}
      {activeTab === 'stock' && (
        <InventoryDashboard
          dashboard={dashboard}
          items={items}
          loading={loading}
          onRefresh={loadAllData}
        />
      )}

      {/* Tab 2: Field Tasks & Calendar Integration */}
      {activeTab === 'tasks' && (
        <TasksManager
          items={items}
          onStockUpdated={loadAllData}
        />
      )}

      {/* Tab 3: Audit Ledger & Traceability */}
      {activeTab === 'ledger' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-purple-800 bg-purple-100 px-2 py-0.5 rounded-full">
                  Immutable Audit Ledger
                </span>
                <span className="text-xs text-slate-500 font-medium">Traceability & Compliance</span>
              </div>
              <h2 className="text-base font-black text-slate-900 mt-1">Resource Movement & Audit Trail</h2>
              <p className="text-xs text-slate-500">
                Every purchase, field consumption, and stock count correction logged with previous and updated balances.
              </p>
            </div>
            <span className="text-xs font-bold text-slate-600">{transactions.length} records</span>
          </div>

          {loading ? (
            <div className="p-12 text-center text-slate-400 text-xs">Loading ledger records...</div>
          ) : transactions.length === 0 ? (
            <div className="p-12 text-center text-slate-400 text-xs">No transactions recorded yet.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Timestamp</th>
                    <th className="px-4 py-3">Item</th>
                    <th className="px-3 py-3">Action</th>
                    <th className="px-3 py-3">Quantity</th>
                    <th className="px-4 py-3">Balance Shift</th>
                    <th className="px-4 py-3">Source & Context</th>
                    <th className="px-4 py-3">Reason / Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((tx) => {
                    const isPurchase = tx.transaction_type === 'PURCHASE';
                    const isConsumption = tx.transaction_type === 'CONSUMPTION';
                    const isAdjustment = tx.transaction_type === 'ADJUSTMENT';

                    return (
                      <tr key={tx.id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3 text-slate-500 text-[11px] whitespace-nowrap">
                          {new Date(tx.created_at).toLocaleString('en-IN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>

                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{tx.item_name}</div>
                          <div className="text-[10px] text-slate-400">{tx.category}</div>
                        </td>

                        <td className="px-3 py-3">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              isPurchase
                                ? 'bg-emerald-100 text-emerald-800'
                                : isConsumption
                                ? 'bg-amber-100 text-amber-800'
                                : isAdjustment
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-blue-100 text-blue-800'
                            }`}
                          >
                            {tx.transaction_type}
                          </span>
                        </td>

                        <td className="px-3 py-3 font-bold text-slate-800">
                          {isPurchase ? `+${tx.quantity}` : isConsumption ? `-${tx.quantity}` : tx.quantity}{' '}
                          <span className="text-[11px] font-normal text-slate-500">{tx.unit}</span>
                        </td>

                        <td className="px-4 py-3 text-[11px]">
                          <span className="text-slate-500">{tx.previous_balance}</span>{' '}
                          <span className="text-slate-400 font-semibold">➔</span>{' '}
                          <span className="font-bold text-slate-900">{tx.new_balance} {tx.unit}</span>
                        </td>

                        <td className="px-4 py-3 text-[11px] text-slate-600">
                          <div className="font-semibold text-slate-700">{tx.source_module}</div>
                          {(tx.related_crop || tx.related_plot_id) && (
                            <div className="text-[10px] text-emerald-700">
                              {tx.related_crop && `${tx.related_crop} `}
                              {tx.related_plot_id && `(${tx.related_plot_id})`}
                            </div>
                          )}
                        </td>

                        <td className="px-4 py-3 text-[11px] text-slate-600">
                          <div className="font-medium text-slate-800">{tx.reason || '—'}</div>
                          {tx.notes && <div className="text-[10px] text-slate-400 italic">{tx.notes}</div>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 4: Digital Twin Live Stock Assessment */}
      {activeTab === 'twin' && (
        <div className="space-y-6">
          <div className="bg-gradient-to-r from-[#17301c] via-[#1a3820] to-[#122818] p-6 rounded-3xl text-white shadow-sm border border-emerald-800/60 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-300 bg-emerald-950/80 px-2 py-0.5 rounded-full border border-emerald-700/50">
                  Digital Twin Synchronized
                </span>
                <span className="text-xs text-emerald-200/80 font-medium">30-Day Operational Projection</span>
              </div>
              <h2 className="text-xl font-black text-white">Live Resource Assessment & What-If Isolation</h2>
              <p className="text-xs text-emerald-100/80 max-w-xl">
                The Digital Twin inspects actual physical and reserved stock from the central inventory. What-If simulations are strictly isolated and never mutate actual stock.
              </p>
            </div>

            <div className="p-3 bg-white/10 rounded-2xl border border-white/10 text-right">
              <div className="text-[10px] uppercase tracking-wider text-emerald-300 font-bold">Sufficiency Rating</div>
              <div className="text-lg font-black text-white mt-0.5">
                {twinAssessment?.stock_sufficiency_status || 'SUFFICIENT'}
              </div>
            </div>
          </div>

          {/* Shortages Alert */}
          {twinAssessment && twinAssessment.shortages_detected && twinAssessment.shortages_detected.length > 0 && (
            <div className="p-4 bg-red-50 rounded-2xl border border-red-200 text-xs text-red-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-red-950">
                <AlertTriangle className="w-4 h-4 text-red-600" />
                <span>Operational Shortages for Planned Schedule</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[11px]">
                {twinAssessment.shortages_detected.map((s, idx) => (
                  <li key={idx}>{s}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Recommendations */}
          {twinAssessment && twinAssessment.purchase_recommendations && twinAssessment.purchase_recommendations.length > 0 && (
            <div className="p-4 bg-emerald-50 rounded-2xl border border-emerald-200 text-xs text-emerald-900 space-y-2">
              <div className="flex items-center gap-2 font-bold text-emerald-950">
                <CheckCircle2 className="w-4 h-4 text-emerald-700" />
                <span>Automated Resource Recommendations</span>
              </div>
              <ul className="list-disc pl-5 space-y-1 text-[11px]">
                {twinAssessment.purchase_recommendations.map((r, idx) => (
                  <li key={idx}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Detailed Item Projections Table */}
          {twinAssessment && twinAssessment.items && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-800">
                Resource Breakdown & 30-Day Projected Balances
              </h3>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Resource</th>
                      <th className="px-3 py-3">Physical Stock</th>
                      <th className="px-3 py-3">Reserved</th>
                      <th className="px-3 py-3">Available Now</th>
                      <th className="px-3 py-3">Planned 30d Usage</th>
                      <th className="px-3 py-3">Projected Balance</th>
                      <th className="px-3 py-3">Rating</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {twinAssessment.items.map((it) => (
                      <tr key={it.item_id} className="hover:bg-slate-50/60">
                        <td className="px-4 py-3">
                          <div className="font-bold text-slate-900">{it.item_name}</div>
                          <div className="text-[10px] text-slate-400">{it.category}</div>
                        </td>
                        <td className="px-3 py-3 font-semibold text-slate-800">
                          {it.physical_stock} {it.unit}
                        </td>
                        <td className="px-3 py-3 text-blue-600 font-semibold">
                          {it.reserved_stock} {it.unit}
                        </td>
                        <td className="px-3 py-3 font-bold text-emerald-700">
                          {it.available_stock} {it.unit}
                        </td>
                        <td className="px-3 py-3 text-slate-600">
                          {it.planned_consumption_30d} {it.unit}
                        </td>
                        <td className="px-3 py-3 font-bold text-slate-900">
                          {it.projected_balance_30d} {it.unit}
                        </td>
                        <td className="px-3 py-3">
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                              it.sufficiency_rating === 'OK'
                                ? 'bg-emerald-100 text-emerald-800'
                                : it.sufficiency_rating === 'DEFICIT'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-amber-100 text-amber-800'
                            }`}
                          >
                            {it.sufficiency_rating}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default InventoryPage;
