import React, { useState, useEffect, useMemo } from 'react';
import {
  Boxes,
  Plus,
  Search,
  Filter,
  CheckCircle2,
  RefreshCw,
  AlertTriangle,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Info,
  DollarSign,
  Layers,
  MapPin,
  ShieldAlert,
} from 'lucide-react';
import {
  InventoryItem,
  InventoryItemCreatePayload,
  InventoryItemUpdatePayload,
  StockAddPayload,
  StockUsePayload,
  InventoryTransaction,
  InventoryDashboardSummary,
  InventoryReportResponse,
} from '../../types/inventory';
import { inventoryApi } from '../../services/inventoryApi';

export const InventoryManagement: React.FC = () => {
  // Navigation active tab
  const [activeTab, setActiveTab] = useState<
    'items' | 'transactions' | 'alerts' | 'reports'
  >('items');

  // Core Data States
  const [dashboard, setDashboard] = useState<InventoryDashboardSummary | null>(null);
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [transactions, setTransactions] = useState<InventoryTransaction[]>([]);
  const [report, setReport] = useState<InventoryReportResponse | null>(null);

  // Loading & Feedback
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Filters
  const [itemSearch, setItemSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL');
  const [stockStatusFilter, setStockStatusFilter] = useState<string>('ALL');
  const [expiryStatusFilter, setExpiryStatusFilter] = useState<string>('ALL');
  const [transactionTypeFilter, setTransactionTypeFilter] = useState<string>('ALL');

  // Modals
  const [showAddItemModal, setShowAddItemModal] = useState<boolean>(false);
  const [showRestockModal, setShowRestockModal] = useState<boolean>(false);
  const [showUseStockModal, setShowUseStockModal] = useState<boolean>(false);
  const [showEditModal, setShowEditModal] = useState<boolean>(false);
  const [selectedItemForAction, setSelectedItemForAction] = useState<InventoryItem | null>(null);

  // Form States
  const [createForm, setCreateForm] = useState<InventoryItemCreatePayload>({
    name: '',
    category: 'SEEDS',
    brand_manufacturer: '',
    current_quantity: 10.0,
    unit: 'kg',
    cost_per_unit: 250.0,
    min_threshold: 5.0,
    purchase_date: new Date().toISOString().split('T')[0],
    expiry_date: '',
    storage_location: 'Dry Input Shed A',
    batch_lot_number: '',
    notes: '',
  });

  const [editForm, setEditForm] = useState<InventoryItemUpdatePayload>({});

  const [restockForm, setRestockForm] = useState<StockAddPayload>({
    quantity: 10.0,
    cost_per_unit: undefined,
    reference_no: '',
    handled_by: 'Balram Farmer',
    transaction_date: new Date().toISOString().split('T')[0],
    notes: 'Seasonal restock purchase',
  });

  const [useForm, setUseForm] = useState<StockUsePayload>({
    quantity: 2.0,
    target_field_plot: 'North Plot - Maize 3.0 ac',
    purpose_activity: 'Scheduled field input application',
    handled_by: 'Kailash Jadhav',
    transaction_date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const showToast = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  const loadAllData = async () => {
    setRefreshing(true);
    try {
      const [dashData, itemsData, txData, repData] = await Promise.all([
        inventoryApi.getDashboard(),
        inventoryApi.listItems(),
        inventoryApi.listTransactions(),
        inventoryApi.getReports(),
      ]);
      setDashboard(dashData);
      setItems(itemsData);
      setTransactions(txData);
      setReport(repData);
    } catch {
      showToast('Error syncing inventory records. Loaded offline dataset.');
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Filtered Inventory Items
  const filteredItems = useMemo(() => {
    return items.filter((item) => {
      const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
      const matchesStock = stockStatusFilter === 'ALL' || item.stock_status === stockStatusFilter;
      let matchesExp = true;
      if (expiryStatusFilter === 'EXPIRING_SOON') {
        matchesExp = item.is_expiring_soon;
      } else if (expiryStatusFilter === 'EXPIRED') {
        matchesExp = item.is_expired;
      } else if (expiryStatusFilter === 'OK') {
        matchesExp = !item.is_expired && !item.is_expiring_soon;
      }

      const s = itemSearch.toLowerCase().trim();
      const matchesSearch =
        !s ||
        item.name.toLowerCase().includes(s) ||
        item.item_code.toLowerCase().includes(s) ||
        (item.brand_manufacturer || '').toLowerCase().includes(s) ||
        (item.storage_location || '').toLowerCase().includes(s);

      return matchesCat && matchesStock && matchesExp && matchesSearch;
    });
  }, [items, categoryFilter, stockStatusFilter, expiryStatusFilter, itemSearch]);

  // Filtered Transactions
  const filteredTransactions = useMemo(() => {
    return transactions.filter((t) => {
      return (
        transactionTypeFilter === 'ALL' || t.transaction_type === transactionTypeFilter
      );
    });
  }, [transactions, transactionTypeFilter]);

  // Handle Create Item
  const handleCreateItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createForm.name.trim()) {
      showToast('Please enter an item name.');
      return;
    }
    try {
      const res = await inventoryApi.createItem(createForm);
      setShowAddItemModal(false);
      showToast(`Material ${res.item_code} (${res.name}) added to inventory!`);
      loadAllData();
      setCreateForm({
        name: '',
        category: 'SEEDS',
        brand_manufacturer: '',
        current_quantity: 10.0,
        unit: 'kg',
        cost_per_unit: 250.0,
        min_threshold: 5.0,
        purchase_date: new Date().toISOString().split('T')[0],
        expiry_date: '',
        storage_location: 'Dry Input Shed A',
        batch_lot_number: '',
        notes: '',
      });
    } catch {
      showToast('Failed to register inventory item.');
    }
  };

  // Handle Edit Item
  const handleEditItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAction) return;
    try {
      await inventoryApi.updateItem(selectedItemForAction.id, editForm);
      setShowEditModal(false);
      setSelectedItemForAction(null);
      showToast('Item specifications updated successfully.');
      loadAllData();
    } catch {
      showToast('Failed to update item.');
    }
  };

  // Handle Restock
  const handleRestock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAction) return;
    if (restockForm.quantity <= 0) {
      showToast('Please specify a positive restock quantity.');
      return;
    }
    try {
      await inventoryApi.addStock(selectedItemForAction.id, restockForm);
      setShowRestockModal(false);
      showToast(`Restocked ${restockForm.quantity} ${selectedItemForAction.unit} to ${selectedItemForAction.name}!`);
      setSelectedItemForAction(null);
      loadAllData();
    } catch {
      showToast('Failed to restock item.');
    }
  };

  // Handle Use Stock
  const handleUseStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItemForAction) return;
    if (useForm.quantity <= 0 || useForm.quantity > selectedItemForAction.current_quantity) {
      showToast(`Quantity must be between 0.1 and ${selectedItemForAction.current_quantity} ${selectedItemForAction.unit}.`);
      return;
    }
    try {
      await inventoryApi.useStock(selectedItemForAction.id, useForm);
      setShowUseStockModal(false);
      showToast(`Logged usage of ${useForm.quantity} ${selectedItemForAction.unit} for ${selectedItemForAction.name}.`);
      setSelectedItemForAction(null);
      loadAllData();
    } catch (err: unknown) {
      const errMessage = err instanceof Error ? err.message : 'Insufficient stock balance.';
      showToast(errMessage);
    }
  };

  // Handle Delete
  const handleDeleteItem = async (id: string, name: string) => {
    if (!window.confirm(`Are you sure you want to delete ${name} from inventory records?`)) return;
    try {
      await inventoryApi.deleteItem(id);
      showToast(`Item ${name} removed.`);
      loadAllData();
    } catch {
      showToast('Failed to delete item.');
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
            <span className="text-xs px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-400/30">
              Live Stock Balancing Active
            </span>
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
            Smart Agricultural Inventory
          </h1>
          <p className="text-emerald-100/80 text-xs md:text-sm mt-1 max-w-2xl leading-relaxed">
            Manage seeds, fertilizers, pesticides, and machinery supplies. Track stock purchases, field usage, real-time balances, low-stock warnings, and material expiry alerts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={loadAllData}
            disabled={refreshing}
            className="px-3.5 py-2.5 bg-white/10 hover:bg-white/20 text-white font-medium rounded-xl text-xs transition-colors flex items-center gap-1.5 border border-white/20"
            title="Refresh inventory"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            onClick={() => setShowAddItemModal(true)}
            className="px-4 py-2.5 bg-emerald-500 hover:bg-emerald-600 text-forest-950 font-bold rounded-xl text-xs transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Plus className="w-4 h-4" /> Add New Material
          </button>
        </div>
      </div>

      {/* Top KPI Cards Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Total Valuation */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Inventory Valuation</span>
            <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700">
              <DollarSign className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            ₹{dashboard ? dashboard.total_valuation.toLocaleString('en-IN') : '...'}
          </div>
          <div className="text-xs text-emerald-700 font-semibold mt-1">
            Total {dashboard?.total_items || items.length} active materials
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            {dashboard?.total_in_stock || 0} items with healthy stock levels
          </div>
        </div>

        {/* Low Stock Alerts */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Low-Stock Warnings</span>
            <div className="p-2 rounded-lg bg-amber-50 text-amber-700">
              <AlertTriangle className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-amber-700">
            {dashboard ? dashboard.low_stock_alerts_count : 0} items
          </div>
          <div className="text-xs text-amber-600 font-semibold mt-1">
            At or below minimum safe threshold
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Replenishment orders recommended
          </div>
        </div>

        {/* Expiry Reminders */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Expiry Reminders</span>
            <div className="p-2 rounded-lg bg-rose-50 text-rose-700">
              <Clock className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-rose-700">
            {dashboard ? dashboard.expiring_soon_count : 0} expiring
          </div>
          <div className="text-xs text-rose-600 font-semibold mt-1">
            {dashboard?.expired_count || 0} expired materials
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Critical for pesticides & treated seeds
          </div>
        </div>

        {/* Total Categories Managed */}
        <div className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 mb-2">
            <span className="text-xs font-bold uppercase tracking-wider">Material Categories</span>
            <div className="p-2 rounded-lg bg-blue-50 text-blue-700">
              <Boxes className="w-4 h-4" />
            </div>
          </div>
          <div className="text-2xl font-black text-slate-900">
            {dashboard?.categories_summary.length || 4} Categories
          </div>
          <div className="text-xs text-blue-700 font-semibold mt-1">
            Seeds, Fertilizers, Sprays, Spares
          </div>
          <div className="text-[11px] text-slate-400 mt-1">
            Across 3 farm storage locations
          </div>
        </div>
      </div>

      {/* Active Critical Alerts Ribbon (if any) */}
      {dashboard && dashboard.active_alerts.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <ShieldAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-xs font-bold text-amber-900">
                Action Required: {dashboard.active_alerts.length} Inventory Attention Alerts
              </div>
              <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                {dashboard.active_alerts[0].item_name}: {dashboard.active_alerts[0].message}
              </p>
            </div>
          </div>
          <button
            onClick={() => setActiveTab('alerts')}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-bold transition-colors whitespace-nowrap self-start md:self-auto"
          >
            Review All Alerts ({dashboard.active_alerts.length}) →
          </button>
        </div>
      )}

      {/* Main Tab Navigation */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-1.5 flex flex-wrap gap-1">
        <button
          onClick={() => setActiveTab('items')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'items'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <Boxes className="w-4 h-4" />
          Stock Catalog ({items.length})
        </button>

        <button
          onClick={() => setActiveTab('transactions')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'transactions'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <ArrowUpRight className="w-4 h-4" />
          Purchases & Usage History ({transactions.length})
        </button>

        <button
          onClick={() => setActiveTab('alerts')}
          className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'alerts'
              ? 'bg-[#1e3220] text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
          }`}
        >
          <AlertTriangle className="w-4 h-4" />
          Alerts & Reorders ({dashboard?.active_alerts.length || 0})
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
          Valuation & Reports
        </button>
      </div>

      {/* ==================================================================== */}
      {/* TAB 1: STOCK CATALOG & INVENTORY MANAGEMENT                         */}
      {/* ==================================================================== */}
      {activeTab === 'items' && (
        <div className="space-y-4">
          {/* Controls Bar */}
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search material name, SKU, brand, location..."
                value={itemSearch}
                onChange={(e) => setItemSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Categories</option>
                <option value="SEEDS">Seeds</option>
                <option value="FERTILIZERS">Fertilizers</option>
                <option value="PESTICIDES">Pesticides & Sprays</option>
                <option value="MACHINERY_SPARES">Machinery Spares</option>
                <option value="IRRIGATION_PACKAGING">Irrigation & Packaging</option>
                <option value="OTHER">Other Supplies</option>
              </select>

              <select
                value={stockStatusFilter}
                onChange={(e) => setStockStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Stock Levels</option>
                <option value="IN_STOCK">In Stock</option>
                <option value="LOW_STOCK">Low Stock</option>
                <option value="OUT_OF_STOCK">Out of Stock</option>
              </select>

              <select
                value={expiryStatusFilter}
                onChange={(e) => setExpiryStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Expiry Statuses</option>
                <option value="OK">Healthy Expiry</option>
                <option value="EXPIRING_SOON">Expiring Soon (≤30d)</option>
                <option value="EXPIRED">Expired</option>
              </select>

              <button
                onClick={() => setShowAddItemModal(true)}
                className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg flex items-center gap-1 shadow-sm"
              >
                <Plus className="w-3.5 h-3.5" /> Add Material
              </button>
            </div>
          </div>

          {/* Stock Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">SKU & Item Name</th>
                    <th className="p-3">Category</th>
                    <th className="p-3">Location & Brand</th>
                    <th className="p-3">Available Stock</th>
                    <th className="p-3">Cost / Unit</th>
                    <th className="p-3">Total Valuation</th>
                    <th className="p-3">Threshold</th>
                    <th className="p-3">Expiry Status</th>
                    <th className="p-3 text-right">Quick Operations</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredItems.length === 0 ? (
                    <tr>
                      <td colSpan={9} className="p-6 text-center text-slate-400">
                        No agricultural materials matching the current filters.
                      </td>
                    </tr>
                  ) : (
                    filteredItems.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{item.name}</div>
                          <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                            {item.item_code} {item.batch_lot_number ? `· Lot ${item.batch_lot_number}` : ''}
                          </div>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                              item.category === 'SEEDS'
                                ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                                : item.category === 'FERTILIZERS'
                                ? 'bg-blue-50 text-blue-800 border border-blue-200'
                                : item.category === 'PESTICIDES'
                                ? 'bg-purple-50 text-purple-800 border border-purple-200'
                                : 'bg-slate-100 text-slate-800 border border-slate-200'
                            }`}
                          >
                            {item.category}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="text-slate-800 font-medium">
                            {item.brand_manufacturer || 'Generic'}
                          </div>
                          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <MapPin className="w-2.5 h-2.5 text-slate-400" />
                            {item.storage_location || 'General Shed'}
                          </div>
                        </td>
                        <td className="p-3">
                          <div className="font-mono font-bold text-sm text-slate-900">
                            {item.current_quantity} {item.unit}
                          </div>
                          <span
                            className={`inline-block text-[10px] font-bold px-1.5 py-0.2 rounded mt-0.5 ${
                              item.stock_status === 'OUT_OF_STOCK'
                                ? 'bg-rose-100 text-rose-800'
                                : item.stock_status === 'LOW_STOCK'
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {item.stock_status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3 font-mono text-slate-700">₹{item.cost_per_unit}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">
                          ₹{item.total_valuation.toLocaleString('en-IN')}
                        </td>
                        <td className="p-3 font-mono text-slate-500">
                          {item.min_threshold} {item.unit}
                        </td>
                        <td className="p-3">
                          {item.expiry_date ? (
                            <div>
                              <div className="text-slate-700 font-mono text-[11px]">{item.expiry_date}</div>
                              {item.is_expired ? (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-50 px-1.5 py-0.5 rounded border border-rose-200">
                                  EXPIRED
                                </span>
                              ) : item.is_expiring_soon ? (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200">
                                  {item.days_until_expiry}d left
                                </span>
                              ) : (
                                <span className="text-[10px] text-slate-400">Valid</span>
                              )}
                            </div>
                          ) : (
                            <span className="text-slate-400 text-[11px]">N/A</span>
                          )}
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => {
                                setSelectedItemForAction(item);
                                setRestockForm({
                                  quantity: 10,
                                  cost_per_unit: item.cost_per_unit,
                                  reference_no: '',
                                  handled_by: 'Balram Farmer',
                                  transaction_date: new Date().toISOString().split('T')[0],
                                  notes: 'Restock purchase',
                                });
                                setShowRestockModal(true);
                              }}
                              className="px-2 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-300 rounded font-bold text-[11px] flex items-center gap-0.5 transition-colors"
                              title="Add stock"
                            >
                              <Plus className="w-3 h-3" /> Restock
                            </button>

                            <button
                              disabled={item.current_quantity <= 0}
                              onClick={() => {
                                setSelectedItemForAction(item);
                                setUseForm({
                                  quantity: Math.min(2, item.current_quantity),
                                  target_field_plot: 'North Plot - Maize 3.0 ac',
                                  purpose_activity: 'Scheduled field input application',
                                  handled_by: 'Kailash Jadhav',
                                  transaction_date: new Date().toISOString().split('T')[0],
                                  notes: '',
                                });
                                setShowUseStockModal(true);
                              }}
                              className="px-2 py-1 bg-blue-50 hover:bg-blue-100 text-blue-800 border border-blue-300 rounded font-bold text-[11px] flex items-center gap-0.5 transition-colors disabled:opacity-40"
                              title="Consume stock for field application"
                            >
                              <ArrowDownRight className="w-3 h-3" /> Use
                            </button>

                            <button
                              onClick={() => {
                                setSelectedItemForAction(item);
                                setEditForm({
                                  name: item.name,
                                  category: item.category,
                                  brand_manufacturer: item.brand_manufacturer || '',
                                  unit: item.unit,
                                  cost_per_unit: item.cost_per_unit,
                                  min_threshold: item.min_threshold,
                                  expiry_date: item.expiry_date || '',
                                  storage_location: item.storage_location || '',
                                  batch_lot_number: item.batch_lot_number || '',
                                  notes: item.notes || '',
                                });
                                setShowEditModal(true);
                              }}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-semibold text-[11px]"
                            >
                              Edit
                            </button>

                            <button
                              onClick={() => handleDeleteItem(item.id, item.name)}
                              className="px-2 py-1 hover:bg-rose-50 text-slate-400 hover:text-rose-600 rounded text-[11px]"
                            >
                              ✕
                            </button>
                          </div>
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
      {/* TAB 2: PURCHASES & USAGE TRANSACTION HISTORY                        */}
      {/* ==================================================================== */}
      {activeTab === 'transactions' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Material Procurement & Field Application Audit Ledger
              </h3>
              <p className="text-xs text-slate-500">
                Trace all restock purchases, receipt references, and crop applications with plot destinations.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={transactionTypeFilter}
                onChange={(e) => setTransactionTypeFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs outline-none text-slate-700 bg-white"
              >
                <option value="ALL">All Operations</option>
                <option value="ADD_STOCK">Restock Purchases (+)</option>
                <option value="USE_STOCK">Field Applications (-)</option>
              </select>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Type</th>
                    <th className="p-3">Material Name & SKU</th>
                    <th className="p-3">Date</th>
                    <th className="p-3">Quantity</th>
                    <th className="p-3">Cost Valuation</th>
                    <th className="p-3">Destination / Reference</th>
                    <th className="p-3">Purpose / Activity</th>
                    <th className="p-3">Handled By</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTransactions.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-6 text-center text-slate-400">
                        No transactions found for the selected filter.
                      </td>
                    </tr>
                  ) : (
                    filteredTransactions.map((tr) => (
                      <tr key={tr.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3">
                          <span
                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                              tr.transaction_type === 'ADD_STOCK'
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-blue-50 text-blue-700 border border-blue-200'
                            }`}
                          >
                            {tr.transaction_type === 'ADD_STOCK' ? (
                              <ArrowUpRight className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <ArrowDownRight className="w-3 h-3 text-blue-600" />
                            )}
                            {tr.transaction_type.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{tr.item_name}</div>
                          <div className="text-[10px] text-slate-500 font-mono">{tr.item_code}</div>
                        </td>
                        <td className="p-3 text-slate-600">{tr.transaction_date}</td>
                        <td className="p-3 font-mono font-bold text-slate-900">
                          {tr.transaction_type === 'ADD_STOCK' ? `+${tr.quantity}` : `-${tr.quantity}`} {tr.unit}
                        </td>
                        <td className="p-3 font-mono text-slate-700">
                          {tr.total_cost ? `₹${tr.total_cost.toLocaleString('en-IN')}` : '—'}
                        </td>
                        <td className="p-3 text-slate-700 font-medium">
                          {tr.target_field_plot || tr.reference_no || 'General Shed'}
                        </td>
                        <td className="p-3 text-slate-600 max-w-xs">{tr.purpose_activity || '—'}</td>
                        <td className="p-3 text-slate-800">{tr.handled_by}</td>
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
      {/* TAB 3: LOW-STOCK & EXPIRY ALERTS CENTER                             */}
      {/* ==================================================================== */}
      {activeTab === 'alerts' && (
        <div className="space-y-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Active Low-Stock Warnings & Material Expiry Reminders
              </h3>
              <p className="text-xs text-slate-500">
                Automated risk triggers notifying farm managers before critical farm operations stall.
              </p>
            </div>
            <button
              onClick={loadAllData}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Recheck Status
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dashboard?.active_alerts.map((alert) => (
              <div
                key={`${alert.item_id}-${alert.alert_type}`}
                className={`p-4 rounded-xl border shadow-sm space-y-3 ${
                  alert.alert_type === 'EXPIRED'
                    ? 'bg-rose-50/70 border-rose-200'
                    : alert.alert_type === 'EXPIRING_SOON'
                    ? 'bg-orange-50/70 border-orange-200'
                    : 'bg-amber-50/70 border-amber-200'
                }`}
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-2">
                    <span
                      className={`p-2 rounded-lg ${
                        alert.alert_type === 'EXPIRED'
                          ? 'bg-rose-200 text-rose-800'
                          : alert.alert_type === 'EXPIRING_SOON'
                          ? 'bg-orange-200 text-orange-800'
                          : 'bg-amber-200 text-amber-800'
                      }`}
                    >
                      <AlertTriangle className="w-4 h-4" />
                    </span>
                    <div>
                      <h4 className="text-xs font-bold text-slate-900">{alert.item_name}</h4>
                      <p className="text-[10px] text-slate-500 font-mono">{alert.item_code} · {alert.category}</p>
                    </div>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase ${
                      alert.severity === 'CRITICAL'
                        ? 'bg-rose-100 text-rose-800'
                        : 'bg-amber-100 text-amber-800'
                    }`}
                  >
                    {alert.alert_type.replace('_', ' ')}
                  </span>
                </div>

                <p className="text-xs text-slate-700 leading-relaxed bg-white/80 p-2.5 rounded-lg border border-slate-200/60">
                  {alert.message}
                </p>

                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-500">
                    Current Balance: <strong className="text-slate-900">{alert.current_quantity} {alert.unit}</strong>
                  </span>
                  <button
                    onClick={() => {
                      const item = items.find((i) => i.id === alert.item_id);
                      if (item) {
                        setSelectedItemForAction(item);
                        setRestockForm({
                          quantity: 10,
                          cost_per_unit: item.cost_per_unit,
                          reference_no: '',
                          handled_by: 'Balram Farmer',
                          transaction_date: new Date().toISOString().split('T')[0],
                          notes: 'Replenishing low inventory',
                        });
                        setShowRestockModal(true);
                      }
                    }}
                    className="px-3 py-1 bg-[#1e3220] hover:bg-[#2d4d31] text-white rounded text-[11px] font-bold transition-colors flex items-center gap-1"
                  >
                    <Plus className="w-3 h-3" /> Reorder Now
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* TAB 4: VALUATION & REPORTS                                          */}
      {/* ==================================================================== */}
      {activeTab === 'reports' && report && (
        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-slate-200 p-6 shadow-sm">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-4">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Agricultural Inventory Valuation & Consumption Audit
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Generated: {new Date(report.generated_at).toLocaleString()} · Nashik Agricultural Zone
                </p>
              </div>
              <button
                onClick={() => window.print()}
                className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5"
              >
                <Layers className="w-4 h-4 text-slate-500" /> Print / Export Audit
              </button>
            </div>

            {/* Top Metric Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 my-6">
              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Total Valuation</span>
                <div className="text-xl font-black text-slate-900 mt-1">
                  ₹{report.total_valuation.toLocaleString('en-IN')}
                </div>
                <span className="text-[10px] text-slate-400">{report.total_items} materials tracked</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Recent Usage Value</span>
                <div className="text-xl font-black text-blue-700 mt-1">
                  ₹{report.total_consumed_value_recent.toLocaleString('en-IN')}
                </div>
                <span className="text-[10px] text-slate-400">Consumed on active plots</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Low Stock Liabilities</span>
                <div className="text-xl font-black text-amber-700 mt-1">
                  {report.low_stock_items.length} items
                </div>
                <span className="text-[10px] text-amber-600">Immediate reorder required</span>
              </div>

              <div className="p-4 rounded-xl bg-slate-50 border border-slate-200/80">
                <span className="text-[11px] text-slate-500 uppercase font-bold">Expiry Attention</span>
                <div className="text-xl font-black text-rose-700 mt-1">
                  {report.expired_items.length + report.expiring_soon_items.length} items
                </div>
                <span className="text-[10px] text-rose-600">Utilize before degradation</span>
              </div>
            </div>

            {/* Category Breakdown Table */}
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-3">
              Valuation Breakdown by Input Category
            </h4>
            <div className="border border-slate-200 rounded-xl overflow-hidden mb-6">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-3">Category</th>
                    <th className="p-3">Item Count</th>
                    <th className="p-3">Total Valuation (₹)</th>
                    <th className="p-3">Low-Stock Warnings</th>
                    <th className="p-3">Expiring Items</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.categories_breakdown.map((cat) => (
                    <tr key={cat.category} className="hover:bg-slate-50/60">
                      <td className="p-3 font-bold text-slate-900">{cat.category}</td>
                      <td className="p-3 text-slate-700 font-mono">{cat.item_count}</td>
                      <td className="p-3 font-mono font-bold text-emerald-800">
                        ₹{cat.total_valuation.toLocaleString('en-IN')}
                      </td>
                      <td className="p-3">
                        {cat.low_stock_count > 0 ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                            {cat.low_stock_count} low
                          </span>
                        ) : (
                          <span className="text-emerald-700 text-[11px]">✓ Normal</span>
                        )}
                      </td>
                      <td className="p-3">
                        {cat.expiring_count > 0 ? (
                          <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                            {cat.expiring_count} alert
                          </span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">None</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Reorder Recommendation Table */}
            {report.low_stock_items.length > 0 && (
              <div>
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-700 mb-3 flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  Recommended Reorder Shopping List
                </h4>
                <div className="border border-amber-200 bg-amber-50/30 rounded-xl overflow-hidden">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-amber-100/60 text-amber-900 font-semibold border-b border-amber-200">
                      <tr>
                        <th className="p-3">SKU & Item Name</th>
                        <th className="p-3">Category</th>
                        <th className="p-3">Current Stock</th>
                        <th className="p-3">Threshold Level</th>
                        <th className="p-3">Suggested Reorder Qty</th>
                        <th className="p-3">Est. Cost (₹)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-amber-100">
                      {report.low_stock_items.map((i) => {
                        const recQty = Math.max(i.min_threshold * 2, i.min_threshold - i.current_quantity);
                        const estCost = recQty * i.cost_per_unit;
                        return (
                          <tr key={i.id} className="hover:bg-amber-50/80">
                            <td className="p-3 font-bold text-slate-900">{i.name} ({i.item_code})</td>
                            <td className="p-3 text-slate-700">{i.category}</td>
                            <td className="p-3 font-mono font-bold text-rose-700">
                              {i.current_quantity} {i.unit}
                            </td>
                            <td className="p-3 font-mono text-slate-600">{i.min_threshold} {i.unit}</td>
                            <td className="p-3 font-mono font-bold text-emerald-800">
                              +{recQty} {i.unit}
                            </td>
                            <td className="p-3 font-mono text-slate-900">
                              ₹{estCost.toLocaleString('en-IN')}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: ADD MATERIAL ITEM                                            */}
      {/* ==================================================================== */}
      {showAddItemModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Boxes className="w-5 h-5 text-emerald-600" />
                Register Agricultural Material
              </h3>
              <button
                onClick={() => setShowAddItemModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateItem} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Item Name *</label>
                <input
                  type="text"
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })}
                  placeholder="e.g. Hybrid Maize Seeds - Pioneer 3396, Urea 46% N"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Category *</label>
                  <select
                    value={createForm.category}
                    onChange={(e) => setCreateForm({ ...createForm, category: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white font-bold text-slate-800"
                  >
                    <option value="SEEDS">Seeds</option>
                    <option value="FERTILIZERS">Fertilizers</option>
                    <option value="PESTICIDES">Pesticides & Bio-Sprays</option>
                    <option value="MACHINERY_SPARES">Machinery Spares</option>
                    <option value="IRRIGATION_PACKAGING">Irrigation & Packaging</option>
                    <option value="OTHER">Other Farm Supplies</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Brand / Manufacturer</label>
                  <input
                    type="text"
                    value={createForm.brand_manufacturer || ''}
                    onChange={(e) => setCreateForm({ ...createForm, brand_manufacturer: e.target.value })}
                    placeholder="e.g. IFFCO, Bayer, Corteva"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Initial Qty *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={createForm.current_quantity}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, current_quantity: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Unit of Measure *</label>
                  <select
                    value={createForm.unit}
                    onChange={(e) => setCreateForm({ ...createForm, unit: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none bg-white"
                  >
                    <option value="kg">kg</option>
                    <option value="bags">bags</option>
                    <option value="liters">liters</option>
                    <option value="packets">packets</option>
                    <option value="bottles">bottles</option>
                    <option value="units">units / meters</option>
                  </select>
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Cost / Unit (₹) *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={createForm.cost_per_unit}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, cost_per_unit: parseFloat(e.target.value) || 0 })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Low-Stock Alert Threshold *</label>
                  <input
                    type="number"
                    step="0.1"
                    required
                    value={createForm.min_threshold}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, min_threshold: parseFloat(e.target.value) || 0 })
                    }
                    placeholder="e.g. 5.0"
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Expiry Date (if perishable)</label>
                  <input
                    type="date"
                    value={createForm.expiry_date || ''}
                    onChange={(e) => setCreateForm({ ...createForm, expiry_date: e.target.value })}
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Storage Location on Farm</label>
                  <input
                    type="text"
                    value={createForm.storage_location || ''}
                    onChange={(e) => setCreateForm({ ...createForm, storage_location: e.target.value })}
                    placeholder="e.g. Shed A - Shelf 2, Chemical Locker"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Batch / Lot Number</label>
                  <input
                    type="text"
                    value={createForm.batch_lot_number || ''}
                    onChange={(e) => setCreateForm({ ...createForm, batch_lot_number: e.target.value })}
                    placeholder="e.g. BN-2026-X1"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Notes & Specifications</label>
                <textarea
                  rows={2}
                  value={createForm.notes || ''}
                  onChange={(e) => setCreateForm({ ...createForm, notes: e.target.value })}
                  placeholder="e.g. Recommended application rate, active ingredient concentration"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowAddItemModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                >
                  Confirm Material
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: RESTOCK / ADD STOCK                                          */}
      {/* ==================================================================== */}
      {showRestockModal && selectedItemForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <Plus className="w-5 h-5 text-emerald-600" />
                Restock Material
              </h3>
              <button
                onClick={() => setShowRestockModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1">
              <div>
                Item: <strong className="text-slate-900">{selectedItemForAction.name}</strong>
              </div>
              <div className="text-slate-500">
                Current Stock:{' '}
                <strong className="text-slate-900 font-mono">
                  {selectedItemForAction.current_quantity} {selectedItemForAction.unit}
                </strong>
              </div>
            </div>

            <form onSubmit={handleRestock} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Quantity to Add ({selectedItemForAction.unit}) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  required
                  value={restockForm.quantity}
                  onChange={(e) =>
                    setRestockForm({ ...restockForm, quantity: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-sm outline-none focus:ring-1 focus:ring-emerald-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Cost / Unit (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={restockForm.cost_per_unit || selectedItemForAction.cost_per_unit}
                    onChange={(e) =>
                      setRestockForm({ ...restockForm, cost_per_unit: parseFloat(e.target.value) || undefined })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Receipt / Bill Ref</label>
                  <input
                    type="text"
                    value={restockForm.reference_no || ''}
                    onChange={(e) => setRestockForm({ ...restockForm, reference_no: e.target.value })}
                    placeholder="e.g. BILL-9921"
                    className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Received / Handled By *</label>
                <input
                  type="text"
                  required
                  value={restockForm.handled_by}
                  onChange={(e) => setRestockForm({ ...restockForm, handled_by: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowRestockModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                >
                  Confirm Restock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: RECORD FIELD USAGE                                           */}
      {/* ==================================================================== */}
      {showUseStockModal && selectedItemForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                <ArrowDownRight className="w-5 h-5 text-blue-600" />
                Record Field Application / Usage
              </h3>
              <button
                onClick={() => setShowUseStockModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-lg text-xs space-y-1">
              <div>
                Material: <strong className="text-slate-900">{selectedItemForAction.name}</strong>
              </div>
              <div className="text-slate-500">
                Available In-Stock:{' '}
                <strong className="text-emerald-700 font-mono font-bold">
                  {selectedItemForAction.current_quantity} {selectedItemForAction.unit}
                </strong>
              </div>
            </div>

            <form onSubmit={handleUseStock} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">
                  Quantity to Consume ({selectedItemForAction.unit}) *
                </label>
                <input
                  type="number"
                  step="0.1"
                  min="0.1"
                  max={selectedItemForAction.current_quantity}
                  required
                  value={useForm.quantity}
                  onChange={(e) =>
                    setUseForm({ ...useForm, quantity: parseFloat(e.target.value) || 0 })
                  }
                  className="w-full p-2 border border-slate-200 rounded-lg font-mono font-bold text-sm outline-none focus:ring-1 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Destination Field / Plot *</label>
                <input
                  type="text"
                  required
                  value={useForm.target_field_plot || ''}
                  onChange={(e) => setUseForm({ ...useForm, target_field_plot: e.target.value })}
                  placeholder="e.g. North Plot - Maize 3.0 ac, Nursery"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Purpose / Crop Stage *</label>
                <input
                  type="text"
                  required
                  value={useForm.purpose_activity || ''}
                  onChange={(e) => setUseForm({ ...useForm, purpose_activity: e.target.value })}
                  placeholder="e.g. Basal top-dressing, Foliar insect spray"
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Applied / Handled By *</label>
                <input
                  type="text"
                  required
                  value={useForm.handled_by}
                  onChange={(e) => setUseForm({ ...useForm, handled_by: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowUseStockModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-xs"
                >
                  Log Usage
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ==================================================================== */}
      {/* MODAL: EDIT ITEM SPECIFICATIONS                                     */}
      {/* ==================================================================== */}
      {showEditModal && selectedItemForAction && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Edit Item: {selectedItemForAction.item_code}
              </h3>
              <button
                onClick={() => setShowEditModal(false)}
                className="text-slate-400 hover:text-slate-600 font-bold text-lg"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleEditItem} className="space-y-4 text-xs">
              <div>
                <label className="block text-slate-600 font-semibold mb-1">Item Name</label>
                <input
                  type="text"
                  value={editForm.name || ''}
                  onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Cost / Unit (₹)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editForm.cost_per_unit || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, cost_per_unit: parseFloat(e.target.value) || undefined })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
                <div>
                  <label className="block text-slate-600 font-semibold mb-1">Alert Threshold</label>
                  <input
                    type="number"
                    step="0.1"
                    value={editForm.min_threshold || ''}
                    onChange={(e) =>
                      setEditForm({ ...editForm, min_threshold: parseFloat(e.target.value) || undefined })
                    }
                    className="w-full p-2 border border-slate-200 rounded-lg font-mono outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Storage Location</label>
                <input
                  type="text"
                  value={editForm.storage_location || ''}
                  onChange={(e) => setEditForm({ ...editForm, storage_location: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editForm.notes || ''}
                  onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
                  className="w-full p-2 border border-slate-200 rounded-lg outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 font-medium rounded-lg text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg text-xs"
                >
                  Save Changes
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
          <span className="font-bold">Agricultural Input Management Best Practice: </span>
          Store seeds in cool, low-humidity storage (&lt;12% RH) to preserve germination vitality. Always segregate chemical pesticides with locked safety doors away from food crops and water distribution sources, and conduct quarterly stock audits prior to seasonal sowing.
        </div>
      </div>
    </div>
  );
};
