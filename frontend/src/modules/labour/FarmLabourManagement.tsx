import React, { useState, useEffect, useMemo } from 'react';
import {
  Users,
  CalendarCheck,
  ClipboardList,
  Wallet,
  BarChart3,
  Plus,
  RefreshCw,
  Search,
  CheckCircle2,
  Clock,
  UserCheck,
  UserX,
  Phone,
  MapPin,
  X,
  CreditCard,
  Banknote,
  Building,
  Check,
  Filter,
} from 'lucide-react';
import {
  LabourWorker,
  WorkerCreatePayload,
  WorkerUpdatePayload,
  LabourAttendance,
  AttendanceCreatePayload,
  LabourTask,
  TaskCreatePayload,
  LabourPayment,
  PaymentCreatePayload,
  LabourDashboardSummary,
  AttendanceReportResponse,
  WageReportResponse,
} from '../../types/labour';
import { labourApi } from '../../services/labourApi';

export const FarmLabourManagement: React.FC = () => {
  // Navigation tabs
  const [activeTab, setActiveTab] = useState<'attendance' | 'workers' | 'tasks' | 'payments' | 'reports'>('attendance');

  // Core Data States
  const [dashboard, setDashboard] = useState<LabourDashboardSummary | null>(null);
  const [workers, setWorkers] = useState<LabourWorker[]>([]);
  const [attendanceList, setAttendanceList] = useState<LabourAttendance[]>([]);
  const [tasks, setTasks] = useState<LabourTask[]>([]);
  const [payments, setPayments] = useState<LabourPayment[]>([]);
  const [attendanceReport, setAttendanceReport] = useState<AttendanceReportResponse | null>(null);
  const [wageReport, setWageReport] = useState<WageReportResponse | null>(null);

  // Loading & Feedback
  const [refreshing, setRefreshing] = useState<boolean>(false);
  const [notification, setNotification] = useState<string | null>(null);

  // Filters & Date States
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [workerSearch, setWorkerSearch] = useState<string>('');
  const [workerRoleFilter, setWorkerRoleFilter] = useState<string>('ALL');
  const [workerStatusFilter, setWorkerStatusFilter] = useState<string>('ALL');
  const [taskStatusFilter, setTaskStatusFilter] = useState<string>('ALL');

  // Modals
  const [showAddWorkerModal, setShowAddWorkerModal] = useState<boolean>(false);
  const [showEditWorkerModal, setShowEditWorkerModal] = useState<boolean>(false);
  const [editingWorker, setEditingWorker] = useState<LabourWorker | null>(null);
  const [showAddTaskModal, setShowAddTaskModal] = useState<boolean>(false);
  const [showAddPaymentModal, setShowAddPaymentModal] = useState<boolean>(false);
  const [targetWorkerForPayment, setTargetWorkerForPayment] = useState<LabourWorker | null>(null);

  // Forms
  const [workerForm, setWorkerForm] = useState<WorkerCreatePayload>({
    name: '',
    phone: '',
    gender: 'Male',
    role: 'General Field Labour',
    daily_wage_rate: 500,
    emergency_contact: '',
    address_village: 'Pimpalgaon Baswant, Nashik',
    status: 'ACTIVE',
    join_date: new Date().toISOString().split('T')[0],
    notes: '',
  });

  const [taskForm, setTaskForm] = useState<TaskCreatePayload>({
    activity_name: '',
    field_plot: 'Central Plot (2.5 ac)',
    crop_name: 'Maize',
    task_date: new Date().toISOString().split('T')[0],
    due_date: new Date().toISOString().split('T')[0],
    assigned_worker_ids: [],
    priority: 'MEDIUM',
    supervisor: 'Balram (Farm Owner)',
    notes: '',
  });

  const [paymentForm, setPaymentForm] = useState<PaymentCreatePayload>({
    worker_id: '',
    amount: 500,
    payment_date: new Date().toISOString().split('T')[0],
    payment_mode: 'Cash',
    reference_no: '',
    notes: '',
  });

  // Load all labour data
  const loadData = async () => {
    setRefreshing(true);
    try {
      const [dash, wrks, atts, tsks, pays, attRep, wgRep] = await Promise.all([
        labourApi.getDashboard(),
        labourApi.listWorkers(),
        labourApi.listAttendance(selectedDate),
        labourApi.listTasks(),
        labourApi.listPayments(),
        labourApi.getAttendanceReport(7),
        labourApi.getWageReport(),
      ]);

      setDashboard(dash);
      setWorkers(wrks);
      setAttendanceList(atts);
      setTasks(tsks);
      setPayments(pays);
      setAttendanceReport(attRep);
      setWageReport(wgRep);
    } catch (err) {
      console.error('Failed to load farm labour data:', err);
    } finally {
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [selectedDate]);

  const notify = (msg: string) => {
    setNotification(msg);
    setTimeout(() => setNotification(null), 4000);
  };

  // --------------------------------------------------------------------------
  // Handlers: Worker Management
  // --------------------------------------------------------------------------
  const handleCreateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workerForm.name || !workerForm.phone || workerForm.daily_wage_rate <= 0) return;
    try {
      const created = await labourApi.createWorker(workerForm);
      setWorkers((prev) => [created, ...prev]);
      setShowAddWorkerModal(false);
      notify(`Worker "${created.name}" registered successfully with wage ₹${created.daily_wage_rate}/day!`);
      loadData();
    } catch {
      alert('Failed to register worker.');
    }
  };

  const handleOpenEditWorker = (w: LabourWorker) => {
    setEditingWorker(w);
    setShowEditWorkerModal(true);
  };

  const handleUpdateWorker = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingWorker) return;
    try {
      const payload: WorkerUpdatePayload = {
        name: editingWorker.name,
        phone: editingWorker.phone,
        gender: editingWorker.gender,
        role: editingWorker.role,
        daily_wage_rate: editingWorker.daily_wage_rate,
        emergency_contact: editingWorker.emergency_contact || undefined,
        address_village: editingWorker.address_village,
        status: editingWorker.status,
        notes: editingWorker.notes || undefined,
      };
      const updated = await labourApi.updateWorker(editingWorker.id, payload);
      setWorkers((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      setShowEditWorkerModal(false);
      notify(`Worker details updated for ${updated.name}.`);
      loadData();
    } catch {
      alert('Failed to update worker.');
    }
  };

  // --------------------------------------------------------------------------
  // Handlers: Attendance & Daily Wages
  // --------------------------------------------------------------------------
  const handleQuickAttendance = async (
    workerId: string,
    status: 'PRESENT' | 'HALF_DAY' | 'ABSENT',
    activityName?: string
  ) => {
    try {
      const payload: AttendanceCreatePayload = {
        worker_id: workerId,
        attendance_date: selectedDate,
        status,
        overtime_hours: 0,
        overtime_amount: 0,
        deduction_amount: 0,
        activity: activityName || 'Field Operations',
      };
      const rec = await labourApi.createAttendance(payload);
      setAttendanceList((prev) => {
        const filtered = prev.filter((a) => a.worker_id !== workerId);
        return [rec, ...filtered];
      });
      notify(`Attendance marked: ${rec.worker_name} (${status}) → Wage ₹${rec.calculated_wage}`);
      loadData();
    } catch {
      alert('Failed to record attendance.');
    }
  };

  const handleMarkAllPresent = async () => {
    try {
      const activeWorkers = workers.filter((w) => w.status === 'ACTIVE');
      const records = activeWorkers.map((w) => ({
        worker_id: w.id,
        status: 'PRESENT' as const,
        activity: 'Daily Field Shift',
      }));
      await labourApi.createBulkAttendance({
        attendance_date: selectedDate,
        records,
      });
      notify(`All ${activeWorkers.length} active workers marked PRESENT for ${selectedDate}!`);
      loadData();
    } catch {
      alert('Failed to mark bulk attendance.');
    }
  };

  // --------------------------------------------------------------------------
  // Handlers: Task Assignments
  // --------------------------------------------------------------------------
  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskForm.activity_name || taskForm.assigned_worker_ids.length === 0) {
      alert('Please enter an activity name and select at least one worker.');
      return;
    }
    try {
      const created = await labourApi.createTask(taskForm);
      setTasks((prev) => [created, ...prev]);
      setShowAddTaskModal(false);
      notify(`Activity "${created.activity_name}" assigned to ${created.workers_count} worker(s)!`);
      loadData();
    } catch {
      alert('Failed to assign task.');
    }
  };

  const handleUpdateTaskStatus = async (
    taskId: string,
    newStatus: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED'
  ) => {
    try {
      const updated = await labourApi.updateTaskStatus(taskId, newStatus);
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      notify(`Task status updated to ${newStatus.replace(/_/g, ' ')}!`);
      loadData();
    } catch {
      alert('Failed to update task status.');
    }
  };

  // --------------------------------------------------------------------------
  // Handlers: Payments & Wage Settlements
  // --------------------------------------------------------------------------
  const handleOpenPaymentModal = (worker?: LabourWorker) => {
    if (worker) {
      setTargetWorkerForPayment(worker);
      setPaymentForm({
        worker_id: worker.id,
        amount: worker.pending_wages || worker.daily_wage_rate,
        payment_date: new Date().toISOString().split('T')[0],
        payment_mode: 'Cash',
        reference_no: '',
        notes: `Wage payout for ${worker.name}`,
      });
    } else if (workers.length > 0) {
      const first = workers[0];
      setTargetWorkerForPayment(first);
      setPaymentForm({
        worker_id: first.id,
        amount: first.pending_wages || first.daily_wage_rate,
        payment_date: new Date().toISOString().split('T')[0],
        payment_mode: 'Cash',
        reference_no: '',
        notes: `Wage payout for ${first.name}`,
      });
    }
    setShowAddPaymentModal(true);
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentForm.worker_id || paymentForm.amount <= 0) return;
    try {
      const payment = await labourApi.createPayment(paymentForm);
      setPayments((prev) => [payment, ...prev]);
      setShowAddPaymentModal(false);
      notify(`Payment of ₹${payment.amount.toLocaleString()} recorded for ${payment.worker_name}!`);
      loadData();
    } catch {
      alert('Failed to record payment.');
    }
  };

  // Filtered workers
  const filteredWorkers = useMemo(() => {
    return workers.filter((w) => {
      const matchesSearch =
        w.name.toLowerCase().includes(workerSearch.toLowerCase()) ||
        w.role.toLowerCase().includes(workerSearch.toLowerCase()) ||
        w.phone.includes(workerSearch);
      const matchesRole = workerRoleFilter === 'ALL' || w.role.toLowerCase().includes(workerRoleFilter.toLowerCase());
      const matchesStatus = workerStatusFilter === 'ALL' || w.status === workerStatusFilter;
      return matchesSearch && matchesRole && matchesStatus;
    });
  }, [workers, workerSearch, workerRoleFilter, workerStatusFilter]);

  // Filtered tasks
  const filteredTasks = useMemo(() => {
    return tasks.filter((t) => taskStatusFilter === 'ALL' || t.status === taskStatusFilter);
  }, [tasks, taskStatusFilter]);

  return (
    <div className="space-y-6">
      {/* ----------------- Top Header Banner ----------------- */}
      <div className="bg-gradient-to-r from-[#1e3220] via-emerald-950 to-teal-950 text-white p-6 rounded-2xl shadow-xl relative overflow-hidden border border-emerald-900/60">
        <div className="absolute right-0 top-0 translate-x-10 -translate-y-10 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
          <div>
            <div className="flex items-center gap-3">
              <span className="bg-emerald-500/20 text-emerald-300 text-xs font-semibold px-3 py-1 rounded-full uppercase tracking-wider border border-emerald-400/30 flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5" />
                Member 3 · Farm Business & Operations
              </span>
              <span className="bg-white/10 text-white/80 text-xs px-2.5 py-1 rounded-full font-mono">
                Deliverable D25
              </span>
            </div>

            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-2 flex items-center gap-2">
              Farm Labour Management & Wage Accounts
            </h1>

            <p className="text-emerald-100/90 text-sm max-w-2xl mt-1.5 leading-relaxed">
              Register farm workers, record daily shift attendance, assign workers to field activities, track task completion, calculate dynamic wages, and disburse transparent wage settlements.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 self-start lg:self-center">
            <button
              onClick={() => setShowAddWorkerModal(true)}
              className="bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-xs px-4 py-2.5 rounded-xl transition-all shadow-md flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" />
              Register New Worker
            </button>

            <button
              onClick={() => handleOpenPaymentModal()}
              className="bg-teal-600 hover:bg-teal-500 text-white font-semibold text-xs px-3.5 py-2.5 rounded-xl transition-all shadow flex items-center gap-1.5"
            >
              <Wallet className="w-4 h-4" />
              Disburse Wage
            </button>

            <button
              onClick={loadData}
              disabled={refreshing}
              className="bg-white/10 hover:bg-white/20 text-white p-2.5 rounded-xl border border-white/20 transition-all disabled:opacity-50"
              title="Refresh Data"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>
      </div>

      {/* Notification Toast */}
      {notification && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl shadow-sm flex items-center justify-between text-xs sm:text-sm animate-fade-in">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span className="font-medium">{notification}</span>
          </div>
          <button onClick={() => setNotification(null)} className="text-emerald-600 hover:text-emerald-800">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* ----------------- Top Executive KPI Cards ----------------- */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        {/* Total Workers */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Total Roster
            </span>
            <div className="w-8 h-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.total_workers || workers.length}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">
            {dashboard?.active_workers || workers.filter((w) => w.status === 'ACTIVE').length} active workers
          </div>
        </div>

        {/* Attendance Today */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Today's Attendance
            </span>
            <div className="w-8 h-8 rounded-lg bg-teal-50 text-teal-700 flex items-center justify-center">
              <CalendarCheck className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold text-slate-900">
              {dashboard?.present_today ?? 2}
            </span>
            <span className="text-xs text-slate-500">present</span>
            {(dashboard?.half_day_today ?? 1) > 0 && (
              <span className="text-xs text-amber-700 font-semibold">
                +{dashboard?.half_day_today} half-day
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {dashboard?.attendance_rate_today ?? 50}% shift turnout
          </div>
        </div>

        {/* Today's Wage Bill */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Today's Wage Bill
            </span>
            <div className="w-8 h-8 rounded-lg bg-sky-50 text-sky-700 flex items-center justify-center">
              <Banknote className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            ₹{(dashboard?.today_wage_bill ?? 1225).toLocaleString()}
          </div>
          <div className="text-[11px] text-sky-700 font-medium mt-1">
            Calculated from today's shifts
          </div>
        </div>

        {/* Pending Wage Liability */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Pending Wage Due
            </span>
            <div className="w-8 h-8 rounded-lg bg-amber-50 text-amber-700 flex items-center justify-center">
              <Wallet className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-amber-800">
            ₹{(dashboard?.total_pending_wages ?? 3000).toLocaleString()}
          </div>
          <div className="text-[11px] text-slate-500 mt-1 flex items-center gap-1">
            <Clock className="w-3 h-3 text-amber-600" />
            <span>Unsettled worker balances</span>
          </div>
        </div>

        {/* Active Farm Tasks */}
        <div className="bg-white rounded-xl p-4 border border-slate-200/80 shadow-sm hover:shadow-md transition-shadow">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
              Field Activities
            </span>
            <div className="w-8 h-8 rounded-lg bg-purple-50 text-purple-700 flex items-center justify-center">
              <ClipboardList className="w-4 h-4" />
            </div>
          </div>
          <div className="mt-2 text-2xl font-bold text-slate-900">
            {dashboard?.active_tasks_count ?? tasks.filter((t) => t.status !== 'COMPLETED').length}
          </div>
          <div className="text-[11px] text-emerald-700 font-medium mt-1">
            {dashboard?.completed_tasks_count ?? tasks.filter((t) => t.status === 'COMPLETED').length} completed tasks
          </div>
        </div>
      </div>

      {/* ----------------- Sub-Tab Navigation Bar ----------------- */}
      <div className="bg-white p-2 rounded-xl border border-slate-200 flex flex-wrap items-center gap-2 shadow-sm">
        <button
          onClick={() => setActiveTab('attendance')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'attendance'
              ? 'bg-emerald-800 text-white shadow'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-50'
          }`}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Daily Attendance & Wages</span>
        </button>

        <button
          onClick={() => setActiveTab('workers')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'workers'
              ? 'bg-emerald-800 text-white shadow'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-50'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Worker Roster ({workers.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('tasks')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'tasks'
              ? 'bg-emerald-800 text-white shadow'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-50'
          }`}
        >
          <ClipboardList className="w-4 h-4" />
          <span>Activity Assignments ({tasks.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('payments')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'payments'
              ? 'bg-emerald-800 text-white shadow'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-50'
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Disbursements & Payouts ({payments.length})</span>
        </button>

        <button
          onClick={() => setActiveTab('reports')}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-bold transition-all ${
            activeTab === 'reports'
              ? 'bg-emerald-800 text-white shadow'
              : 'text-slate-600 hover:text-emerald-800 hover:bg-slate-50'
          }`}
        >
          <BarChart3 className="w-4 h-4" />
          <span>Attendance & Wage Reports</span>
        </button>
      </div>

      {/* ---------------------------------------------------------------------- */}
      {/* TAB 1: DAILY ATTENDANCE & WAGES */}
      {/* ---------------------------------------------------------------------- */}
      {activeTab === 'attendance' && (
        <div className="space-y-4">
          {/* Header & Date Selector */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <CalendarCheck className="w-5 h-5 text-emerald-700" />
                Daily Shift Attendance & Dynamic Wage Calculations
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Mark shift attendance: Present (1.0x wage), Half-day (0.5x wage), or Absent (0x). Wages are automatically calculated.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-lg px-3 py-1.5 text-xs">
                <span className="font-semibold text-slate-600">Date:</span>
                <input
                  type="date"
                  value={selectedDate}
                  onChange={(e) => setSelectedDate(e.target.value)}
                  className="bg-transparent font-bold text-slate-800 outline-none cursor-pointer"
                />
              </div>

              <button
                onClick={handleMarkAllPresent}
                className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-3 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm"
              >
                <Check className="w-4 h-4" />
                Mark All Active Present
              </button>
            </div>
          </div>

          {/* Attendance Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {workers
              .filter((w) => w.status === 'ACTIVE')
              .map((worker) => {
                const att = attendanceList.find((a) => a.worker_id === worker.id);
                const currentStatus = att?.status;

                return (
                  <div
                    key={worker.id}
                    className={`bg-white rounded-xl border p-4 shadow-sm transition-all flex flex-col justify-between ${
                      currentStatus === 'PRESENT'
                        ? 'border-emerald-300 bg-emerald-50/20'
                        : currentStatus === 'HALF_DAY'
                        ? 'border-amber-300 bg-amber-50/20'
                        : currentStatus === 'ABSENT'
                        ? 'border-rose-200 bg-rose-50/20'
                        : 'border-slate-200'
                    }`}
                  >
                    <div>
                      {/* Worker Info */}
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-bold text-slate-900 text-sm">{worker.name}</h3>
                          <div className="text-[11px] text-emerald-800 font-semibold">{worker.role}</div>
                          <div className="text-[11px] text-slate-400 mt-0.5">{worker.address_village}</div>
                        </div>

                        <div className="text-right">
                          <span className="text-[10px] text-slate-400 uppercase font-semibold">Standard Wage</span>
                          <div className="text-xs font-extrabold text-slate-800">₹{worker.daily_wage_rate}/day</div>
                        </div>
                      </div>

                      {/* Current Status Badge */}
                      <div className="mt-3 p-2.5 rounded-lg bg-slate-50 border border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500 font-medium">Shift Status:</span>
                        {currentStatus ? (
                          <span
                            className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${
                              currentStatus === 'PRESENT'
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : currentStatus === 'HALF_DAY'
                                ? 'bg-amber-100 text-amber-800 border border-amber-300'
                                : 'bg-rose-100 text-rose-800 border border-rose-300'
                            }`}
                          >
                            {currentStatus === 'PRESENT'
                              ? 'PRESENT (Full Shift)'
                              : currentStatus === 'HALF_DAY'
                              ? 'HALF-DAY (0.5x)'
                              : 'ABSENT'}
                          </span>
                        ) : (
                          <span className="text-slate-400 italic">Not marked yet</span>
                        )}
                      </div>

                      {/* Wage calculation info */}
                      {att && (
                        <div className="mt-2.5 flex items-center justify-between text-xs px-1">
                          <span className="text-slate-500">Calculated Daily Wage:</span>
                          <span className="font-extrabold text-emerald-800 text-sm">
                            ₹{att.calculated_wage.toLocaleString()}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Quick Attendance Toggle Buttons */}
                    <div className="mt-4 pt-3 border-t border-slate-100 flex items-center gap-1.5">
                      <button
                        onClick={() => handleQuickAttendance(worker.id, 'PRESENT', 'General Field Operations')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                          currentStatus === 'PRESENT'
                            ? 'bg-emerald-700 text-white shadow-sm'
                            : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                        }`}
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Present
                      </button>

                      <button
                        onClick={() => handleQuickAttendance(worker.id, 'HALF_DAY', 'Morning Half Shift')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                          currentStatus === 'HALF_DAY'
                            ? 'bg-amber-600 text-white shadow-sm'
                            : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                        }`}
                      >
                        <Clock className="w-3.5 h-3.5" />
                        Half-Day
                      </button>

                      <button
                        onClick={() => handleQuickAttendance(worker.id, 'ABSENT')}
                        className={`flex-1 py-1.5 px-2 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 ${
                          currentStatus === 'ABSENT'
                            ? 'bg-rose-700 text-white shadow-sm'
                            : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                        }`}
                      >
                        <UserX className="w-3.5 h-3.5" />
                        Absent
                      </button>
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* TAB 2: WORKER ROSTER & REGISTRATION */}
      {/* ---------------------------------------------------------------------- */}
      {activeTab === 'workers' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-700" />
                Farm Worker Directory & Profile Records
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Registered agricultural labour workforce with roles, base wage rates, and cumulative earnings.
              </p>
            </div>

            <button
              onClick={() => setShowAddWorkerModal(true)}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm self-start sm:self-center"
            >
              <Plus className="w-4 h-4" />
              Register New Worker
            </button>
          </div>

          {/* Search & Filter Bar */}
          <div className="bg-white p-3 rounded-xl border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="relative flex-1 min-w-[220px]">
              <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search worker name, skill role, village, phone..."
                value={workerSearch}
                onChange={(e) => setWorkerSearch(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
              />
            </div>

            <div className="flex items-center gap-2">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              <select
                value={workerRoleFilter}
                onChange={(e) => setWorkerRoleFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700"
              >
                <option value="ALL">All Roles</option>
                <option value="Harvester">Harvester</option>
                <option value="Irrigation">Irrigation</option>
                <option value="Sprayer">Sprayer</option>
                <option value="Tractor">Tractor Driver</option>
                <option value="Weeding">Weeding</option>
                <option value="General">General Farm Hand</option>
              </select>
              <select
                value={workerStatusFilter}
                onChange={(e) => setWorkerStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-1.5 outline-none text-slate-700"
              >
                <option value="ALL">All Statuses</option>
                <option value="ACTIVE">ACTIVE</option>
                <option value="INACTIVE">INACTIVE</option>
              </select>
            </div>
          </div>

          {/* Worker Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Worker Name</th>
                    <th className="p-3">Phone & Emergency</th>
                    <th className="p-3">Skill Role</th>
                    <th className="p-3">Base Wage</th>
                    <th className="p-3">Village</th>
                    <th className="p-3">Total Earned</th>
                    <th className="p-3">Total Paid</th>
                    <th className="p-3">Pending Wages</th>
                    <th className="p-3">Status</th>
                    <th className="p-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredWorkers.length === 0 ? (
                    <tr>
                      <td colSpan={10} className="p-8 text-center text-slate-400">
                        No farm workers found matching the search criteria.
                      </td>
                    </tr>
                  ) : (
                    filteredWorkers.map((w) => (
                      <tr key={w.id} className="hover:bg-slate-50/80 transition-colors">
                        <td className="p-3">
                          <div className="font-bold text-slate-900">{w.name}</div>
                          <div className="text-[10px] text-slate-400">{w.gender} · Joined {w.join_date || '2026'}</div>
                        </td>
                        <td className="p-3">
                          <div className="text-slate-800 font-medium flex items-center gap-1">
                            <Phone className="w-3 h-3 text-slate-400" /> {w.phone}
                          </div>
                          {w.emergency_contact && (
                            <div className="text-[10px] text-slate-400 truncate max-w-[150px]">
                              Emerg: {w.emergency_contact}
                            </div>
                          )}
                        </td>
                        <td className="p-3">
                          <span className="bg-emerald-50 text-emerald-800 border border-emerald-100 px-2 py-0.5 rounded font-medium text-[11px]">
                            {w.role}
                          </span>
                        </td>
                        <td className="p-3 font-extrabold text-slate-800">
                          ₹{w.daily_wage_rate} <span className="font-normal text-slate-500">/ day</span>
                        </td>
                        <td className="p-3 text-slate-600 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-slate-400" /> {w.address_village}
                        </td>
                        <td className="p-3 font-bold text-slate-800">₹{(w.total_earned || 0).toLocaleString()}</td>
                        <td className="p-3 font-semibold text-emerald-700">₹{(w.total_paid || 0).toLocaleString()}</td>
                        <td className="p-3">
                          <span
                            className={`font-bold ${
                              (w.pending_wages || 0) > 0 ? 'text-amber-700' : 'text-slate-400'
                            }`}
                          >
                            ₹{(w.pending_wages || 0).toLocaleString()}
                          </span>
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                              w.status === 'ACTIVE'
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-slate-100 text-slate-500'
                            }`}
                          >
                            {w.status}
                          </span>
                        </td>
                        <td className="p-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleOpenPaymentModal(w)}
                              className="px-2 py-1 bg-teal-50 hover:bg-teal-100 text-teal-800 rounded font-semibold text-[11px] transition-colors"
                              title="Pay Wage"
                            >
                              Pay
                            </button>
                            <button
                              onClick={() => handleOpenEditWorker(w)}
                              className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded font-semibold text-[11px] transition-colors"
                            >
                              Edit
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

      {/* ---------------------------------------------------------------------- */}
      {/* TAB 3: ACTIVITY ASSIGNMENTS & TASK TRACKING */}
      {/* ---------------------------------------------------------------------- */}
      {activeTab === 'tasks' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-emerald-700" />
                Farm Activity Assignments & Task Lifecycle
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assign registered workers to specific field plots, crops, and operations. Track execution from Pending to In Progress and Completed.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={taskStatusFilter}
                onChange={(e) => setTaskStatusFilter(e.target.value)}
                className="border border-slate-200 rounded-lg px-2.5 py-2 text-xs outline-none bg-white font-medium"
              >
                <option value="ALL">All Task Statuses</option>
                <option value="PENDING">PENDING</option>
                <option value="IN_PROGRESS">IN PROGRESS</option>
                <option value="COMPLETED">COMPLETED</option>
              </select>

              <button
                onClick={() => setShowAddTaskModal(true)}
                className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                Assign Activity
              </button>
            </div>
          </div>

          {/* Task Cards Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredTasks.length === 0 ? (
              <div className="col-span-full bg-white rounded-xl p-8 border border-slate-200 text-center text-slate-400">
                No activity tasks found for the selected filter.
              </div>
            ) : (
              filteredTasks.map((task) => (
                <div
                  key={task.id}
                  className={`bg-white rounded-xl border p-4 shadow-sm hover:shadow transition-all flex flex-col justify-between ${
                    task.status === 'COMPLETED'
                      ? 'border-emerald-200 bg-emerald-50/10'
                      : task.status === 'IN_PROGRESS'
                      ? 'border-sky-300 bg-sky-50/10'
                      : 'border-amber-200 bg-amber-50/10'
                  }`}
                >
                  <div>
                    {/* Top Badges */}
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                          task.priority === 'HIGH' || task.priority === 'URGENT'
                            ? 'bg-rose-100 text-rose-800'
                            : task.priority === 'MEDIUM'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {task.priority} PRIORITY
                      </span>

                      <span
                        className={`text-[10px] font-bold px-2.5 py-0.5 rounded-full ${
                          task.status === 'COMPLETED'
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : task.status === 'IN_PROGRESS'
                            ? 'bg-sky-100 text-sky-800 border border-sky-300'
                            : 'bg-amber-100 text-amber-800 border border-amber-300'
                        }`}
                      >
                        {task.status.replace(/_/g, ' ')}
                      </span>
                    </div>

                    <h3 className="font-extrabold text-slate-900 text-sm">{task.activity_name}</h3>

                    <div className="text-xs text-slate-600 mt-1 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-slate-400" />
                      <span>{task.field_plot} · <strong className="text-slate-800">{task.crop_name}</strong></span>
                    </div>

                    {/* Assigned Workers */}
                    <div className="mt-3 p-2 rounded-lg bg-slate-50 border border-slate-100 text-xs">
                      <div className="text-[10px] font-semibold text-slate-400 uppercase">
                        Assigned Workforce ({task.workers_count})
                      </div>
                      <div className="font-semibold text-slate-800 mt-0.5 truncate">
                        {task.assigned_worker_names?.join(', ') || 'Assigned Workers'}
                      </div>
                    </div>

                    {task.notes && (
                      <p className="text-xs text-slate-500 italic mt-2.5 line-clamp-2">
                        "{task.notes}"
                      </p>
                    )}
                  </div>

                  {/* Task Action Controls */}
                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="text-[11px] text-slate-400">Date: {task.task_date}</span>

                    <div className="flex items-center gap-1.5">
                      {task.status === 'PENDING' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'IN_PROGRESS')}
                          className="px-2.5 py-1 bg-sky-600 hover:bg-sky-700 text-white rounded font-semibold text-[11px] transition-colors"
                        >
                          Start Task
                        </button>
                      )}

                      {task.status === 'IN_PROGRESS' && (
                        <button
                          onClick={() => handleUpdateTaskStatus(task.id, 'COMPLETED')}
                          className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded font-semibold text-[11px] flex items-center gap-1 transition-colors"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Complete
                        </button>
                      )}

                      {task.status === 'COMPLETED' && (
                        <span className="text-emerald-700 font-bold flex items-center gap-1 text-[11px]">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Done
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* TAB 4: DISBURSEMENTS & WAGE SETTLEMENTS */}
      {/* ---------------------------------------------------------------------- */}
      {activeTab === 'payments' && (
        <div className="space-y-4">
          <div className="bg-white p-4 rounded-xl border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="text-base sm:text-lg font-bold text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-700" />
                Worker Wage Disbursements & Payment Audit Ledger
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Record wage settlements disbursed via Cash, UPI, or Bank Transfer. Track balance pending wages.
              </p>
            </div>

            <button
              onClick={() => handleOpenPaymentModal()}
              className="bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold px-4 py-2.5 rounded-lg flex items-center gap-1.5 transition-colors shadow-sm self-start sm:self-center"
            >
              <Plus className="w-4 h-4" />
              Record New Payment
            </button>
          </div>

          {/* Payment History Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase tracking-wider">
                  <tr>
                    <th className="p-3">Payment Date</th>
                    <th className="p-3">Worker Name</th>
                    <th className="p-3">Disbursed Amount</th>
                    <th className="p-3">Payment Mode</th>
                    <th className="p-3">Reference / Receipt</th>
                    <th className="p-3">Notes</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {payments.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="p-8 text-center text-slate-400">
                        No payments recorded yet. Click "Record New Payment" to log wage disbursements.
                      </td>
                    </tr>
                  ) : (
                    payments.map((p) => (
                      <tr key={p.id} className="hover:bg-slate-50">
                        <td className="p-3 text-slate-500 font-mono">{p.payment_date}</td>
                        <td className="p-3 font-bold text-slate-900">{p.worker_name}</td>
                        <td className="p-3 font-extrabold text-emerald-700 text-sm">
                          ₹{p.amount.toLocaleString()}
                        </td>
                        <td className="p-3">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold flex items-center gap-1 w-fit ${
                              p.payment_mode === 'UPI'
                                ? 'bg-sky-100 text-sky-800'
                                : p.payment_mode === 'Bank Transfer'
                                ? 'bg-purple-100 text-purple-800'
                                : 'bg-emerald-100 text-emerald-800'
                            }`}
                          >
                            {p.payment_mode === 'UPI' && <CreditCard className="w-3 h-3" />}
                            {p.payment_mode === 'Bank Transfer' && <Building className="w-3 h-3" />}
                            {p.payment_mode === 'Cash' && <Banknote className="w-3 h-3" />}
                            {p.payment_mode}
                          </span>
                        </td>
                        <td className="p-3 text-slate-500 font-mono">{p.reference_no || '—'}</td>
                        <td className="p-3 text-slate-600">{p.notes || 'Wage Settlement'}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* TAB 5: REPORTS & AUDIT LOGS */}
      {/* ---------------------------------------------------------------------- */}
      {activeTab === 'reports' && (
        <div className="space-y-6">
          {/* Attendance Report Summary */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <BarChart3 className="w-5 h-5 text-emerald-700" />
                  Past 7-Day Attendance & Wage Bill Summary
                </h3>
                <p className="text-xs text-slate-500">
                  Total Man-Days: <strong>{attendanceReport?.total_man_days || 0} days</strong> · Total Period Wage Bill: <strong>₹{(attendanceReport?.total_wage_bill || 0).toLocaleString()}</strong>
                </p>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200">
                  <tr>
                    <th className="p-2.5">Date</th>
                    <th className="p-2.5">Full Day (Present)</th>
                    <th className="p-2.5">Half-Day</th>
                    <th className="p-2.5">Absent</th>
                    <th className="p-2.5 text-right">Daily Wage Bill</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendanceReport?.daily_records.map((r) => (
                    <tr key={r.date} className="hover:bg-slate-50">
                      <td className="p-2.5 font-bold font-mono text-slate-800">{r.date}</td>
                      <td className="p-2.5 text-emerald-700 font-semibold">{r.total_present} workers</td>
                      <td className="p-2.5 text-amber-700 font-semibold">{r.total_half_day} workers</td>
                      <td className="p-2.5 text-rose-700 font-semibold">{r.total_absent} workers</td>
                      <td className="p-2.5 text-right font-extrabold text-slate-900">
                        ₹{r.total_wage.toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Wage Liability Report per Worker */}
          <div className="bg-white p-5 rounded-xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                  <Wallet className="w-5 h-5 text-teal-700" />
                  Cumulative Worker Wage Balances & Liabilities
                </h3>
                <p className="text-xs text-slate-500">
                  Individual worker breakdown of days worked, total earned, total paid, and pending balance.
                </p>
              </div>

              <div className="text-right">
                <span className="text-xs text-slate-400">Total Pending Liability:</span>
                <div className="text-lg font-extrabold text-amber-700">
                  ₹{(wageReport?.total_pending_all || 0).toLocaleString()}
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 font-semibold border-b border-slate-200 uppercase">
                  <tr>
                    <th className="p-2.5">Worker Name</th>
                    <th className="p-2.5">Role</th>
                    <th className="p-2.5">Wage Rate</th>
                    <th className="p-2.5">Present / Half / Absent</th>
                    <th className="p-2.5">Total Earned</th>
                    <th className="p-2.5">Total Paid</th>
                    <th className="p-2.5">Pending Balance</th>
                    <th className="p-2.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {wageReport?.workers.map((w) => (
                    <tr key={w.worker_id} className="hover:bg-slate-50">
                      <td className="p-2.5 font-bold text-slate-900">{w.worker_name}</td>
                      <td className="p-2.5 text-slate-600">{w.role}</td>
                      <td className="p-2.5 font-semibold text-slate-700">₹{w.daily_wage_rate}/day</td>
                      <td className="p-2.5 text-slate-600">
                        {w.days_present} P · {w.days_half_day} H · {w.days_absent} A
                      </td>
                      <td className="p-2.5 font-bold text-slate-900">₹{w.total_earned.toLocaleString()}</td>
                      <td className="p-2.5 font-semibold text-emerald-700">₹{w.total_paid.toLocaleString()}</td>
                      <td className="p-2.5">
                        <span
                          className={`font-extrabold ${
                            w.pending_balance > 0 ? 'text-amber-700' : 'text-emerald-700'
                          }`}
                        >
                          ₹{w.pending_balance.toLocaleString()}
                        </span>
                      </td>
                      <td className="p-2.5 text-right">
                        {w.pending_balance > 0 ? (
                          <button
                            onClick={() => {
                              const match = workers.find((item) => item.id === w.worker_id);
                              handleOpenPaymentModal(match);
                            }}
                            className="px-2.5 py-1 bg-emerald-700 hover:bg-emerald-800 text-white rounded font-semibold text-[11px] transition-colors"
                          >
                            Settle Due
                          </button>
                        ) : (
                          <span className="text-slate-400 font-semibold text-[11px]">Fully Paid</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 1: REGISTER WORKER */}
      {/* ---------------------------------------------------------------------- */}
      {showAddWorkerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-700" />
                Register New Farm Worker
              </h3>
              <button onClick={() => setShowAddWorkerModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateWorker} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Worker Full Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Ramesh Patil"
                  value={workerForm.name}
                  onChange={(e) => setWorkerForm({ ...workerForm, name: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    placeholder="10-digit number"
                    value={workerForm.phone}
                    onChange={(e) => setWorkerForm({ ...workerForm, phone: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Gender</label>
                  <select
                    value={workerForm.gender}
                    onChange={(e) => setWorkerForm({ ...workerForm, gender: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Primary Skill Role *</label>
                  <select
                    value={workerForm.role}
                    onChange={(e) => setWorkerForm({ ...workerForm, role: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="General Field Labour">General Field Labour</option>
                    <option value="Weeding & Intercultural Specialist">Weeding Specialist</option>
                    <option value="Harvesting & Sorting Specialist">Harvesting Specialist</option>
                    <option value="Tractor & Machinery Operator">Tractor Operator</option>
                    <option value="Spraying & Irrigation Supervisor">Spraying / Irrigation</option>
                    <option value="Sowing & Transplanting Specialist">Sowing Specialist</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Daily Base Wage Rate (₹) *</label>
                  <input
                    type="number"
                    min="100"
                    step="25"
                    required
                    value={workerForm.daily_wage_rate}
                    onChange={(e) => setWorkerForm({ ...workerForm, daily_wage_rate: parseFloat(e.target.value) || 0 })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none font-bold text-emerald-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Village / Address *</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Pimpalgaon Baswant, Nashik"
                    value={workerForm.address_village}
                    onChange={(e) => setWorkerForm({ ...workerForm, address_village: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Emergency Contact</label>
                  <input
                    type="text"
                    placeholder="e.g. Wife / Brother (Phone)"
                    value={workerForm.emergency_contact || ''}
                    onChange={(e) => setWorkerForm({ ...workerForm, emergency_contact: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Notes / Experience</label>
                <textarea
                  rows={2}
                  placeholder="Special agricultural skills, past experience, tools operated..."
                  value={workerForm.notes || ''}
                  onChange={(e) => setWorkerForm({ ...workerForm, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddWorkerModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold"
                >
                  Register Worker
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 2: EDIT WORKER */}
      {/* ---------------------------------------------------------------------- */}
      {showEditWorkerModal && editingWorker && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Users className="w-5 h-5 text-emerald-700" />
                Edit Worker Details
              </h3>
              <button onClick={() => setShowEditWorkerModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleUpdateWorker} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Worker Name *</label>
                <input
                  type="text"
                  required
                  value={editingWorker.name}
                  onChange={(e) => setEditingWorker({ ...editingWorker, name: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Phone Number *</label>
                  <input
                    type="tel"
                    required
                    value={editingWorker.phone}
                    onChange={(e) => setEditingWorker({ ...editingWorker, phone: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Daily Base Wage Rate (₹) *</label>
                  <input
                    type="number"
                    min="100"
                    step="25"
                    required
                    value={editingWorker.daily_wage_rate}
                    onChange={(e) =>
                      setEditingWorker({
                        ...editingWorker,
                        daily_wage_rate: parseFloat(e.target.value) || 0,
                      })
                    }
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none font-bold text-emerald-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Skill Role</label>
                  <input
                    type="text"
                    value={editingWorker.role}
                    onChange={(e) => setEditingWorker({ ...editingWorker, role: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Status</label>
                  <select
                    value={editingWorker.status}
                    onChange={(e) =>
                      setEditingWorker({
                        ...editingWorker,
                        status: e.target.value as 'ACTIVE' | 'INACTIVE',
                      })
                    }
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white font-bold"
                  >
                    <option value="ACTIVE">ACTIVE</option>
                    <option value="INACTIVE">INACTIVE</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Village / Locality</label>
                <input
                  type="text"
                  value={editingWorker.address_village}
                  onChange={(e) => setEditingWorker({ ...editingWorker, address_village: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Notes</label>
                <textarea
                  rows={2}
                  value={editingWorker.notes || ''}
                  onChange={(e) => setEditingWorker({ ...editingWorker, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowEditWorkerModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold"
                >
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 3: ASSIGN ACTIVITY TASK */}
      {/* ---------------------------------------------------------------------- */}
      {showAddTaskModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <ClipboardList className="w-5 h-5 text-emerald-700" />
                Assign Farm Activity Task
              </h3>
              <button onClick={() => setShowAddTaskModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateTask} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Activity Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Sowing & Fertilizer Basal Application"
                  value={taskForm.activity_name}
                  onChange={(e) => setTaskForm({ ...taskForm, activity_name: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Field Plot *</label>
                  <select
                    value={taskForm.field_plot}
                    onChange={(e) => setTaskForm({ ...taskForm, field_plot: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="North Plot (3.0 ac)">North Plot (3.0 ac)</option>
                    <option value="Central Plot (2.5 ac)">Central Plot (2.5 ac)</option>
                    <option value="South Plot (3.0 ac)">South Plot (3.0 ac)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Target Crop *</label>
                  <select
                    value={taskForm.crop_name}
                    onChange={(e) => setTaskForm({ ...taskForm, crop_name: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="Maize">Maize</option>
                    <option value="Soybean">Soybean</option>
                    <option value="Wheat">Wheat</option>
                    <option value="Tomato">Tomato</option>
                    <option value="Paddy">Paddy</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Task Date *</label>
                  <input
                    type="date"
                    required
                    value={taskForm.task_date}
                    onChange={(e) => setTaskForm({ ...taskForm, task_date: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Priority</label>
                  <select
                    value={taskForm.priority}
                    onChange={(e) => setTaskForm({ ...taskForm, priority: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white font-medium"
                  >
                    <option value="LOW">LOW</option>
                    <option value="MEDIUM">MEDIUM</option>
                    <option value="HIGH">HIGH</option>
                    <option value="URGENT">URGENT</option>
                  </select>
                </div>
              </div>

              {/* Worker Multi-Selection */}
              <div>
                <label className="block text-slate-700 font-semibold mb-1.5">
                  Select Workers to Assign ({taskForm.assigned_worker_ids.length} selected) *
                </label>
                <div className="max-h-36 overflow-y-auto border border-slate-200 rounded-lg p-2 space-y-1.5 divide-y divide-slate-100">
                  {workers
                    .filter((w) => w.status === 'ACTIVE')
                    .map((w) => {
                      const isChecked = taskForm.assigned_worker_ids.includes(w.id);
                      return (
                        <label
                          key={w.id}
                          className="flex items-center justify-between text-xs cursor-pointer pt-1 hover:bg-slate-50 p-1 rounded"
                        >
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={isChecked}
                              onChange={() => {
                                setTaskForm((prev) => ({
                                  ...prev,
                                  assigned_worker_ids: isChecked
                                    ? prev.assigned_worker_ids.filter((id) => id !== w.id)
                                    : [...prev.assigned_worker_ids, w.id],
                                }));
                              }}
                              className="rounded border-slate-300 text-emerald-600 focus:ring-emerald-500 cursor-pointer"
                            />
                            <span className="font-semibold text-slate-800">{w.name}</span>
                          </div>
                          <span className="text-[11px] text-slate-500">{w.role}</span>
                        </label>
                      );
                    })}
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Instructions / Notes</label>
                <textarea
                  rows={2}
                  placeholder="Field coordinates, dosage, equipment to use..."
                  value={taskForm.notes || ''}
                  onChange={(e) => setTaskForm({ ...taskForm, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddTaskModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold"
                >
                  Assign Task
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ---------------------------------------------------------------------- */}
      {/* MODAL 4: RECORD WAGE PAYMENT */}
      {/* ---------------------------------------------------------------------- */}
      {showAddPaymentModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 border border-slate-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
                <Wallet className="w-5 h-5 text-emerald-700" />
                Record Wage Disbursement
              </h3>
              <button onClick={() => setShowAddPaymentModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRecordPayment} className="space-y-3 text-xs">
              <div>
                <label className="block text-slate-700 font-semibold mb-1">Select Worker *</label>
                <select
                  value={paymentForm.worker_id}
                  onChange={(e) => {
                    const match = workers.find((w) => w.id === e.target.value);
                    setTargetWorkerForPayment(match || null);
                    setPaymentForm({
                      ...paymentForm,
                      worker_id: e.target.value,
                      amount: match?.pending_wages || match?.daily_wage_rate || 500,
                    });
                  }}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white font-bold"
                >
                  {workers.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name} (Pending: ₹{w.pending_wages || 0})
                    </option>
                  ))}
                </select>
              </div>

              {targetWorkerForPayment && (
                <div className="bg-amber-50 border border-amber-200 p-2.5 rounded-lg text-xs flex justify-between">
                  <span className="text-amber-900 font-medium">Pending Wage Balance:</span>
                  <span className="font-extrabold text-amber-900">
                    ₹{(targetWorkerForPayment.pending_wages || 0).toLocaleString()}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Disbursed Amount (₹) *</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={paymentForm.amount}
                    onChange={(e) => setPaymentForm({ ...paymentForm, amount: parseFloat(e.target.value) || 0 })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none font-bold text-emerald-800 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Payment Mode *</label>
                  <select
                    value={paymentForm.payment_mode}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_mode: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none bg-white"
                  >
                    <option value="Cash">Cash</option>
                    <option value="UPI">UPI</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={paymentForm.payment_date}
                    onChange={(e) => setPaymentForm({ ...paymentForm, payment_date: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Reference / UTR No</label>
                  <input
                    type="text"
                    placeholder="e.g. UPI-123456"
                    value={paymentForm.reference_no || ''}
                    onChange={(e) => setPaymentForm({ ...paymentForm, reference_no: e.target.value })}
                    className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-700 font-semibold mb-1">Notes</label>
                <input
                  type="text"
                  placeholder="e.g. Weekly settlement for harvesting shift"
                  value={paymentForm.notes || ''}
                  onChange={(e) => setPaymentForm({ ...paymentForm, notes: e.target.value })}
                  className="w-full border border-slate-200 rounded-lg p-2 text-xs focus:ring-1 focus:ring-emerald-500 outline-none"
                />
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAddPaymentModal(false)}
                  className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-emerald-700 hover:bg-emerald-800 text-white rounded-lg font-bold"
                >
                  Confirm Payout
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default FarmLabourManagement;
