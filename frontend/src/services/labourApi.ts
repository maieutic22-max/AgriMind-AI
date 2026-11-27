import { apiClient } from './api';
import {
  LabourWorker,
  WorkerCreatePayload,
  WorkerUpdatePayload,
  LabourAttendance,
  AttendanceCreatePayload,
  AttendanceBulkCreatePayload,
  LabourTask,
  TaskCreatePayload,
  LabourPayment,
  PaymentCreatePayload,
  LabourDashboardSummary,
  AttendanceReportResponse,
  WageReportResponse,
} from '../types/labour';

const W1_ID = '11110000-1111-2222-3333-444455556661';
const W2_ID = '11110000-1111-2222-3333-444455556662';
const W3_ID = '11110000-1111-2222-3333-444455556663';
const W4_ID = '11110000-1111-2222-3333-444455556664';
const W5_ID = '11110000-1111-2222-3333-444455556665';

const TODAY_STR = new Date().toISOString().split('T')[0];

const FALLBACK_WORKERS: LabourWorker[] = [
  {
    id: W1_ID,
    name: 'Kailash Jadhav',
    phone: '9822101122',
    gender: 'Male',
    role: 'General Field Labour & Sower',
    daily_wage_rate: 500,
    emergency_contact: 'Sunita Jadhav (Wife) - 9822101123',
    address_village: 'Pimpalgaon Baswant, Nashik',
    status: 'ACTIVE',
    join_date: '2026-01-15',
    notes: 'Experienced in precision line sowing, bed formation, and weeding.',
    total_earned: 2100,
    total_paid: 1000,
    pending_wages: 1100,
    days_present: 4,
    days_half_day: 0,
    days_absent: 0,
  },
  {
    id: W2_ID,
    name: 'Sunita More',
    phone: '9822202233',
    gender: 'Female',
    role: 'Weeding & Intercultural Specialist',
    daily_wage_rate: 450,
    emergency_contact: 'Santosh More (Brother) - 9822202234',
    address_village: 'Ozar Kasba, Nashik',
    status: 'ACTIVE',
    join_date: '2026-02-01',
    notes: 'Skilled hand weeder, vegetable picker, and harvest grading.',
    total_earned: 1350,
    total_paid: 450,
    pending_wages: 900,
    days_present: 3,
    days_half_day: 0,
    days_absent: 0,
  },
  {
    id: W3_ID,
    name: 'Pandurang Shinde',
    phone: '9822303344',
    gender: 'Male',
    role: 'Tractor & Machinery Operator',
    daily_wage_rate: 650,
    emergency_contact: 'Ganesh Shinde (Son) - 9822303345',
    address_village: 'Dindori Rural, Nashik',
    status: 'ACTIVE',
    join_date: '2026-01-10',
    notes: 'Operates tractor, rotavator, seed drill, and power sprayer safely.',
    total_earned: 750,
    total_paid: 750,
    pending_wages: 0,
    days_present: 1,
    days_half_day: 0,
    days_absent: 1,
  },
  {
    id: W4_ID,
    name: 'Rukmini Gaikwad',
    phone: '9822404455',
    gender: 'Female',
    role: 'Harvesting & Sorting Specialist',
    daily_wage_rate: 450,
    emergency_contact: 'Namdev Gaikwad (Husband) - 9822404456',
    address_village: 'Sinnar Ghat, Nashik',
    status: 'ACTIVE',
    join_date: '2026-03-05',
    notes: 'Fast picker for tomato, chilli, and maize cob harvesting.',
    total_earned: 450,
    total_paid: 0,
    pending_wages: 450,
    days_present: 1,
    days_half_day: 0,
    days_absent: 0,
  },
  {
    id: W5_ID,
    name: 'Dnyaneshwar Pawar',
    phone: '9822505566',
    gender: 'Male',
    role: 'Spraying & Irrigation Supervisor',
    daily_wage_rate: 550,
    emergency_contact: 'Ashok Pawar (Brother) - 9822505567',
    address_village: 'Chandwad Basti, Nashik',
    status: 'ACTIVE',
    join_date: '2026-02-20',
    notes: 'Certified in knapsack sprayer operation, safety gear, and drip line maintenance.',
    total_earned: 550,
    total_paid: 0,
    pending_wages: 550,
    days_present: 0,
    days_half_day: 2,
    days_absent: 0,
  },
];

const FALLBACK_ATTENDANCE: LabourAttendance[] = [
  {
    id: 'att-1',
    worker_id: W1_ID,
    worker_name: 'Kailash Jadhav',
    worker_role: 'General Field Labour & Sower',
    attendance_date: TODAY_STR,
    status: 'PRESENT',
    multiplier: 1.0,
    daily_wage_rate: 500,
    calculated_wage: 500,
    overtime_hours: 0,
    overtime_amount: 0,
    deduction_amount: 0,
    activity: 'Weeding & Earthing Up',
    notes: 'Central Plot',
  },
  {
    id: 'att-2',
    worker_id: W2_ID,
    worker_name: 'Sunita More',
    worker_role: 'Weeding & Intercultural Specialist',
    attendance_date: TODAY_STR,
    status: 'PRESENT',
    multiplier: 1.0,
    daily_wage_rate: 450,
    calculated_wage: 450,
    overtime_hours: 0,
    overtime_amount: 0,
    deduction_amount: 0,
    activity: 'Weeding & Earthing Up',
    notes: 'Central Plot',
  },
  {
    id: 'att-3',
    worker_id: W5_ID,
    worker_name: 'Dnyaneshwar Pawar',
    worker_role: 'Spraying & Irrigation Supervisor',
    attendance_date: TODAY_STR,
    status: 'HALF_DAY',
    multiplier: 0.5,
    daily_wage_rate: 550,
    calculated_wage: 275,
    overtime_hours: 0,
    overtime_amount: 0,
    deduction_amount: 0,
    activity: 'Foliar Micronutrient Spraying',
    notes: 'Morning shift only',
  },
  {
    id: 'att-4',
    worker_id: W3_ID,
    worker_name: 'Pandurang Shinde',
    worker_role: 'Tractor & Machinery Operator',
    attendance_date: TODAY_STR,
    status: 'ABSENT',
    multiplier: 0.0,
    daily_wage_rate: 650,
    calculated_wage: 0,
    overtime_hours: 0,
    overtime_amount: 0,
    deduction_amount: 0,
    notes: 'Informed leave for village fair',
  },
];

const FALLBACK_TASKS: LabourTask[] = [
  {
    id: 'task-1',
    activity_name: 'Weeding & Intercultural Operations',
    field_plot: 'Central Plot (2.5 ac)',
    crop_name: 'Maize',
    task_date: TODAY_STR,
    due_date: TODAY_STR,
    assigned_worker_ids: [W1_ID, W2_ID],
    assigned_worker_names: ['Kailash Jadhav', 'Sunita More'],
    workers_count: 2,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    supervisor: 'Balram (Farm Owner)',
    notes: 'Clear broadleaf weeds and earth up hybrid maize rows before fertilizer top-dressing.',
  },
  {
    id: 'task-2',
    activity_name: 'Foliar Micronutrient & Neem Spraying',
    field_plot: 'North Plot (3.0 ac)',
    crop_name: 'Soybean',
    task_date: TODAY_STR,
    due_date: TODAY_STR,
    assigned_worker_ids: [W5_ID],
    assigned_worker_names: ['Dnyaneshwar Pawar'],
    workers_count: 1,
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    supervisor: 'Balram (Farm Owner)',
    notes: 'Preventive organic neem oil (1500 ppm) + Boron micronutrient spray.',
  },
  {
    id: 'task-3',
    activity_name: 'Tractor Rotavator Pre-Sowing Tillage',
    field_plot: 'South Plot (3.0 ac)',
    crop_name: 'Wheat & Gram',
    task_date: TODAY_STR,
    assigned_worker_ids: [W3_ID],
    assigned_worker_names: ['Pandurang Shinde'],
    workers_count: 1,
    status: 'COMPLETED',
    priority: 'HIGH',
    completion_date: TODAY_STR,
    supervisor: 'Balram (Farm Owner)',
    notes: 'Fine tilth prepared with 2 passes of 45HP tractor rotavator.',
  },
];

const FALLBACK_PAYMENTS: LabourPayment[] = [
  {
    id: 'pay-1',
    worker_id: W1_ID,
    worker_name: 'Kailash Jadhav',
    payment_date: TODAY_STR,
    amount: 1000,
    payment_mode: 'UPI',
    reference_no: 'UPI-IND-882201991',
    notes: 'Weekly partial wage settlement',
  },
  {
    id: 'pay-2',
    worker_id: W2_ID,
    worker_name: 'Sunita More',
    payment_date: TODAY_STR,
    amount: 450,
    payment_mode: 'Cash',
    notes: 'Direct cash payment for earlier weeding shift',
  },
  {
    id: 'pay-3',
    worker_id: W3_ID,
    worker_name: 'Pandurang Shinde',
    payment_date: TODAY_STR,
    amount: 750,
    payment_mode: 'Bank Transfer',
    reference_no: 'NEFT-SBI-4400192',
    notes: 'Tractor operation wage + overtime',
  },
];

export const labourApi = {
  /**
   * Get Farm Labour Dashboard summary metrics
   */
  async getDashboard(): Promise<LabourDashboardSummary> {
    try {
      const res = await apiClient.get<LabourDashboardSummary>('/labour/dashboard');
      return res.data;
    } catch {
      return {
        total_workers: FALLBACK_WORKERS.length,
        active_workers: FALLBACK_WORKERS.filter((w) => w.status === 'ACTIVE').length,
        present_today: 2,
        half_day_today: 1,
        absent_today: 1,
        attendance_rate_today: 50.0,
        today_wage_bill: 1225.0,
        total_wages_earned: 5200.0,
        total_wages_paid: 2200.0,
        total_pending_wages: 3000.0,
        active_tasks_count: 2,
        completed_tasks_count: 1,
      };
    }
  },

  /**
   * List all registered workers
   */
  async listWorkers(status?: string, role?: string): Promise<LabourWorker[]> {
    try {
      const res = await apiClient.get<LabourWorker[]>('/labour/workers', {
        params: { status, role },
      });
      return res.data;
    } catch {
      let result = [...FALLBACK_WORKERS];
      if (status) {
        result = result.filter((w) => w.status === status.toUpperCase());
      }
      if (role) {
        result = result.filter((w) => w.role.toLowerCase().includes(role.toLowerCase()));
      }
      return result;
    }
  },

  /**
   * Register a new worker
   */
  async createWorker(payload: WorkerCreatePayload): Promise<LabourWorker> {
    try {
      const res = await apiClient.post<LabourWorker>('/labour/workers', payload);
      return res.data;
    } catch {
      const newWorker: LabourWorker = {
        id: `worker-${Date.now()}`,
        name: payload.name,
        phone: payload.phone,
        gender: payload.gender,
        role: payload.role,
        daily_wage_rate: payload.daily_wage_rate,
        emergency_contact: payload.emergency_contact,
        address_village: payload.address_village,
        status: (payload.status?.toUpperCase() as 'ACTIVE' | 'INACTIVE') || 'ACTIVE',
        join_date: payload.join_date || TODAY_STR,
        notes: payload.notes,
        total_earned: 0,
        total_paid: 0,
        pending_wages: 0,
        days_present: 0,
        days_half_day: 0,
        days_absent: 0,
        created_at: new Date().toISOString(),
      };
      FALLBACK_WORKERS.unshift(newWorker);
      return newWorker;
    }
  },

  /**
   * Get single worker details
   */
  async getWorker(workerId: string): Promise<LabourWorker> {
    try {
      const res = await apiClient.get<LabourWorker>(`/labour/workers/${workerId}`);
      return res.data;
    } catch {
      const match = FALLBACK_WORKERS.find((w) => w.id === workerId);
      if (match) return match;
      return FALLBACK_WORKERS[0];
    }
  },

  /**
   * Update worker details
   */
  async updateWorker(workerId: string, payload: WorkerUpdatePayload): Promise<LabourWorker> {
    try {
      const res = await apiClient.put<LabourWorker>(`/labour/workers/${workerId}`, payload);
      return res.data;
    } catch {
      const worker = FALLBACK_WORKERS.find((w) => w.id === workerId);
      if (!worker) throw new Error('Worker not found');
      if (payload.name) worker.name = payload.name;
      if (payload.phone) worker.phone = payload.phone;
      if (payload.gender) worker.gender = payload.gender;
      if (payload.role) worker.role = payload.role;
      if (payload.daily_wage_rate) worker.daily_wage_rate = payload.daily_wage_rate;
      if (payload.emergency_contact !== undefined) worker.emergency_contact = payload.emergency_contact;
      if (payload.address_village) worker.address_village = payload.address_village;
      if (payload.status) worker.status = payload.status.toUpperCase() as 'ACTIVE' | 'INACTIVE';
      if (payload.notes !== undefined) worker.notes = payload.notes;
      return worker;
    }
  },

  /**
   * List attendance records
   */
  async listAttendance(attendanceDate?: string, workerId?: string): Promise<LabourAttendance[]> {
    try {
      const res = await apiClient.get<LabourAttendance[]>('/labour/attendance', {
        params: { attendance_date: attendanceDate, worker_id: workerId },
      });
      return res.data;
    } catch {
      let result = [...FALLBACK_ATTENDANCE];
      if (attendanceDate) {
        result = result.filter((a) => a.attendance_date === attendanceDate);
      }
      if (workerId) {
        result = result.filter((a) => a.worker_id === workerId);
      }
      return result;
    }
  },

  /**
   * Record single attendance
   */
  async createAttendance(payload: AttendanceCreatePayload): Promise<LabourAttendance> {
    try {
      const res = await apiClient.post<LabourAttendance>('/labour/attendance', payload);
      return res.data;
    } catch {
      const worker = FALLBACK_WORKERS.find((w) => w.id === payload.worker_id);
      const mult = payload.status === 'PRESENT' ? 1.0 : payload.status === 'HALF_DAY' ? 0.5 : 0.0;
      const baseWage = worker ? worker.daily_wage_rate : 500;
      const otAmt = payload.overtime_amount || 0;
      const dedAmt = payload.deduction_amount || 0;
      const calcWage = Math.max(0, baseWage * mult + otAmt - dedAmt);

      const newAtt: LabourAttendance = {
        id: `att-${Date.now()}`,
        worker_id: payload.worker_id,
        worker_name: worker?.name || 'Farm Worker',
        worker_role: worker?.role || 'Labour',
        attendance_date: payload.attendance_date || TODAY_STR,
        status: payload.status,
        multiplier: mult,
        daily_wage_rate: baseWage,
        calculated_wage: calcWage,
        overtime_hours: payload.overtime_hours || 0,
        overtime_amount: otAmt,
        deduction_amount: dedAmt,
        activity: payload.activity,
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_ATTENDANCE.unshift(newAtt);
      return newAtt;
    }
  },

  /**
   * Record bulk attendance
   */
  async createBulkAttendance(payload: AttendanceBulkCreatePayload): Promise<LabourAttendance[]> {
    try {
      const res = await apiClient.post<LabourAttendance[]>('/labour/attendance/bulk', payload);
      return res.data;
    } catch {
      const createdList: LabourAttendance[] = [];
      for (const item of payload.records) {
        const worker = FALLBACK_WORKERS.find((w) => w.id === item.worker_id);
        const mult = item.status === 'PRESENT' ? 1.0 : item.status === 'HALF_DAY' ? 0.5 : 0.0;
        const baseWage = worker ? worker.daily_wage_rate : 500;
        const otAmt = item.overtime_amount || 0;
        const dedAmt = item.deduction_amount || 0;
        const calcWage = Math.max(0, baseWage * mult + otAmt - dedAmt);

        const newAtt: LabourAttendance = {
          id: `att-${Date.now()}-${item.worker_id.slice(-4)}`,
          worker_id: item.worker_id,
          worker_name: worker?.name || 'Farm Worker',
          worker_role: worker?.role || 'Labour',
          attendance_date: payload.attendance_date,
          status: item.status,
          multiplier: mult,
          daily_wage_rate: baseWage,
          calculated_wage: calcWage,
          overtime_hours: item.overtime_hours || 0,
          overtime_amount: otAmt,
          deduction_amount: dedAmt,
          activity: item.activity,
          notes: item.notes,
          created_at: new Date().toISOString(),
        };
        FALLBACK_ATTENDANCE.unshift(newAtt);
        createdList.push(newAtt);
      }
      return createdList;
    }
  },

  /**
   * List tasks / farm activity assignments
   */
  async listTasks(status?: string): Promise<LabourTask[]> {
    try {
      const res = await apiClient.get<LabourTask[]>('/labour/tasks', {
        params: { status },
      });
      return res.data;
    } catch {
      let tasks = [...FALLBACK_TASKS];
      if (status) {
        tasks = tasks.filter((t) => t.status === status.toUpperCase());
      }
      return tasks;
    }
  },

  /**
   * Assign workers to farm activity task
   */
  async createTask(payload: TaskCreatePayload): Promise<LabourTask> {
    try {
      const res = await apiClient.post<LabourTask>('/labour/tasks', payload);
      return res.data;
    } catch {
      const workerNames = payload.assigned_worker_ids.map(
        (wid) => FALLBACK_WORKERS.find((w) => w.id === wid)?.name || 'Worker'
      );
      const newTask: LabourTask = {
        id: `task-${Date.now()}`,
        activity_name: payload.activity_name,
        field_plot: payload.field_plot,
        crop_name: payload.crop_name,
        task_date: payload.task_date || TODAY_STR,
        due_date: payload.due_date,
        assigned_worker_ids: payload.assigned_worker_ids,
        assigned_worker_names: workerNames,
        workers_count: payload.assigned_worker_ids.length || 1,
        status: 'PENDING',
        priority: (payload.priority?.toUpperCase() as 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT') || 'MEDIUM',
        supervisor: payload.supervisor || 'Balram (Farm Owner)',
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_TASKS.unshift(newTask);
      return newTask;
    }
  },

  /**
   * Update task status (PENDING, IN_PROGRESS, COMPLETED)
   */
  async updateTaskStatus(
    taskId: string,
    status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED',
    notes?: string
  ): Promise<LabourTask> {
    try {
      const res = await apiClient.put<LabourTask>(`/labour/tasks/${taskId}/status`, {
        status,
        notes,
      });
      return res.data;
    } catch {
      const task = FALLBACK_TASKS.find((t) => t.id === taskId);
      if (!task) throw new Error('Task not found');
      task.status = status;
      if (status === 'COMPLETED') {
        task.completion_date = TODAY_STR;
      }
      if (notes) {
        task.notes = `${task.notes || ''}\n[Update]: ${notes}`.trim();
      }
      return task;
    }
  },

  /**
   * List payments
   */
  async listPayments(workerId?: string): Promise<LabourPayment[]> {
    try {
      const res = await apiClient.get<LabourPayment[]>('/labour/payments', {
        params: { worker_id: workerId },
      });
      return res.data;
    } catch {
      if (workerId) {
        return FALLBACK_PAYMENTS.filter((p) => p.worker_id === workerId);
      }
      return FALLBACK_PAYMENTS;
    }
  },

  /**
   * Record wage payment
   */
  async createPayment(payload: PaymentCreatePayload): Promise<LabourPayment> {
    try {
      const res = await apiClient.post<LabourPayment>('/labour/payments', payload);
      return res.data;
    } catch {
      const worker = FALLBACK_WORKERS.find((w) => w.id === payload.worker_id);
      const newPayment: LabourPayment = {
        id: `pay-${Date.now()}`,
        worker_id: payload.worker_id,
        worker_name: worker?.name || 'Worker',
        payment_date: payload.payment_date || TODAY_STR,
        amount: payload.amount,
        payment_mode: (payload.payment_mode as 'Cash' | 'UPI' | 'Bank Transfer') || 'Cash',
        reference_no: payload.reference_no,
        notes: payload.notes,
        created_at: new Date().toISOString(),
      };
      FALLBACK_PAYMENTS.unshift(newPayment);
      if (worker) {
        worker.total_paid = (worker.total_paid || 0) + payload.amount;
        worker.pending_wages = Math.max(0, (worker.total_earned || 0) - (worker.total_paid || 0));
      }
      return newPayment;
    }
  },

  /**
   * Get attendance reports
   */
  async getAttendanceReport(days: number = 7): Promise<AttendanceReportResponse> {
    try {
      const res = await apiClient.get<AttendanceReportResponse>('/labour/reports/attendance', {
        params: { days },
      });
      return res.data;
    } catch {
      return {
        start_date: TODAY_STR,
        end_date: TODAY_STR,
        total_days: days,
        total_man_days: 12.5,
        total_wage_bill: 5650.0,
        daily_records: [
          { date: TODAY_STR, total_present: 2, total_half_day: 1, total_absent: 1, total_wage: 1225.0 },
        ],
      };
    }
  },

  /**
   * Get worker wage liability reports
   */
  async getWageReport(): Promise<WageReportResponse> {
    try {
      const res = await apiClient.get<WageReportResponse>('/labour/reports/wages');
      return res.data;
    } catch {
      const workersReport = FALLBACK_WORKERS.map((w) => ({
        worker_id: w.id,
        worker_name: w.name,
        role: w.role,
        daily_wage_rate: w.daily_wage_rate,
        days_present: w.days_present || 0,
        days_half_day: w.days_half_day || 0,
        days_absent: w.days_absent || 0,
        total_earned: w.total_earned || 0,
        total_paid: w.total_paid || 0,
        pending_balance: w.pending_wages || 0,
      }));
      return {
        report_generated_date: TODAY_STR,
        total_workers_counted: workersReport.length,
        total_earned_all: workersReport.reduce((a, b) => a + b.total_earned, 0),
        total_paid_all: workersReport.reduce((a, b) => a + b.total_paid, 0),
        total_pending_all: workersReport.reduce((a, b) => a + b.pending_balance, 0),
        workers: workersReport,
      };
    }
  },
};
