export interface LabourWorker {
  id: string;
  farm_id?: string | null;
  name: string;
  phone: string;
  gender: string;
  role: string;
  daily_wage_rate: number;
  emergency_contact?: string | null;
  address_village: string;
  status: 'ACTIVE' | 'INACTIVE';
  join_date?: string | null;
  notes?: string | null;
  created_at?: string | null;
  // Computed metrics
  total_earned?: number;
  total_paid?: number;
  pending_wages?: number;
  days_present?: number;
  days_half_day?: number;
  days_absent?: number;
}

export interface WorkerCreatePayload {
  name: string;
  phone: string;
  gender: string;
  role: string;
  daily_wage_rate: number;
  emergency_contact?: string;
  address_village: string;
  status?: string;
  join_date?: string;
  notes?: string;
}

export interface WorkerUpdatePayload {
  name?: string;
  phone?: string;
  gender?: string;
  role?: string;
  daily_wage_rate?: number;
  emergency_contact?: string;
  address_village?: string;
  status?: string;
  notes?: string;
}

export interface LabourAttendance {
  id: string;
  worker_id: string;
  worker_name?: string;
  worker_role?: string;
  attendance_date: string;
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT';
  multiplier: number;
  daily_wage_rate: number;
  calculated_wage: number;
  overtime_hours: number;
  overtime_amount: number;
  deduction_amount: number;
  activity?: string | null;
  notes?: string | null;
  created_at?: string | null;
}

export interface AttendanceCreatePayload {
  worker_id: string;
  attendance_date?: string;
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT';
  overtime_hours?: number;
  overtime_amount?: number;
  deduction_amount?: number;
  activity?: string;
  notes?: string;
}

export interface AttendanceBulkItem {
  worker_id: string;
  status: 'PRESENT' | 'HALF_DAY' | 'ABSENT';
  overtime_hours?: number;
  overtime_amount?: number;
  deduction_amount?: number;
  activity?: string;
  notes?: string;
}

export interface AttendanceBulkCreatePayload {
  attendance_date: string;
  records: AttendanceBulkItem[];
}

export interface LabourTask {
  id: string;
  activity_name: string;
  field_plot: string;
  crop_name: string;
  task_date: string;
  due_date?: string | null;
  assigned_worker_ids: string[];
  assigned_worker_names?: string[];
  workers_count: number;
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  priority: 'LOW' | 'MEDIUM' | 'HIGH' | 'URGENT';
  completion_date?: string | null;
  supervisor: string;
  notes?: string | null;
  created_at?: string | null;
}

export interface TaskCreatePayload {
  activity_name: string;
  field_plot: string;
  crop_name: string;
  task_date?: string;
  due_date?: string;
  assigned_worker_ids: string[];
  priority?: string;
  supervisor?: string;
  notes?: string;
}

export interface TaskUpdateStatusPayload {
  status: 'PENDING' | 'IN_PROGRESS' | 'COMPLETED';
  completion_date?: string;
  notes?: string;
}

export interface LabourPayment {
  id: string;
  worker_id: string;
  worker_name?: string;
  payment_date: string;
  amount: number;
  payment_mode: 'Cash' | 'UPI' | 'Bank Transfer';
  reference_no?: string | null;
  notes?: string | null;
  created_at?: string | null;
}

export interface PaymentCreatePayload {
  worker_id: string;
  amount: number;
  payment_date?: string;
  payment_mode: string;
  reference_no?: string;
  notes?: string;
}

export interface LabourDashboardSummary {
  total_workers: number;
  active_workers: number;
  present_today: number;
  half_day_today: number;
  absent_today: number;
  attendance_rate_today: number;
  today_wage_bill: number;
  total_wages_earned: number;
  total_wages_paid: number;
  total_pending_wages: number;
  active_tasks_count: number;
  completed_tasks_count: number;
}

export interface AttendanceReportItem {
  date: string;
  total_present: number;
  total_half_day: number;
  total_absent: number;
  total_wage: number;
}

export interface AttendanceReportResponse {
  start_date: string;
  end_date: string;
  total_days: number;
  total_man_days: number;
  total_wage_bill: number;
  daily_records: AttendanceReportItem[];
}

export interface WorkerWageReportItem {
  worker_id: string;
  worker_name: string;
  role: string;
  daily_wage_rate: number;
  days_present: number;
  days_half_day: number;
  days_absent: number;
  total_earned: number;
  total_paid: number;
  pending_balance: number;
}

export interface WageReportResponse {
  report_generated_date: string;
  total_workers_counted: number;
  total_earned_all: number;
  total_paid_all: number;
  total_pending_all: number;
  workers: WorkerWageReportItem[];
}
