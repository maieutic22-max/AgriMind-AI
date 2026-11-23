export interface EquipmentItem {
  id: string;
  owner_id: string;
  owner_name?: string;
  owner_phone?: string;
  name: string;
  category: string;
  description?: string;
  brand?: string;
  model_name?: string;
  manufacturing_year?: number;
  image_url?: string;
  rental_price: number;
  pricing_unit: 'hour' | 'day' | 'acre' | string;
  security_deposit: number;
  condition: 'Excellent' | 'Good' | 'Fair' | string;
  location_name: string;
  latitude?: number | null;
  longitude?: number | null;
  delivery_available: boolean;
  delivery_charge: number;
  operator_provided: boolean;
  operator_charge: number;
  is_available: boolean;
  min_rental_duration: number;
  max_rental_duration?: number | null;
  distance_km?: number | null;
  rating: number;
  total_bookings_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface EquipmentCreateInput {
  name: string;
  category: string;
  description?: string;
  brand?: string;
  model_name?: string;
  manufacturing_year?: number;
  image_url?: string;
  rental_price: number;
  pricing_unit: string;
  security_deposit?: number;
  condition?: string;
  location_name: string;
  latitude?: number;
  longitude?: number;
  delivery_available: boolean;
  delivery_charge?: number;
  operator_provided: boolean;
  operator_charge?: number;
  min_rental_duration?: number;
  max_rental_duration?: number;
}

export interface EquipmentUpdateInput {
  name?: string;
  category?: string;
  description?: string;
  brand?: string;
  model_name?: string;
  manufacturing_year?: number;
  image_url?: string;
  rental_price?: number;
  pricing_unit?: string;
  security_deposit?: number;
  condition?: string;
  location_name?: string;
  latitude?: number;
  longitude?: number;
  delivery_available?: boolean;
  delivery_charge?: number;
  operator_provided?: boolean;
  operator_charge?: number;
  is_available?: boolean;
  min_rental_duration?: number;
  max_rental_duration?: number;
}

export interface EquipmentCategoryCount {
  category: string;
  count: number;
}

export interface BookingRequestInput {
  equipment_id: string;
  farm_id?: string;
  start_date: string;
  end_date: string;
  duration: number;
  pricing_unit?: string;
  delivery_requested: boolean;
  operator_requested: boolean;
  purpose?: string;
  farm_location?: string;
  notes?: string;
}

export interface BookingRecord {
  id: string;
  equipment_id: string;
  equipment_name: string;
  equipment_category: string;
  equipment_image_url?: string;
  owner_id: string;
  owner_name?: string;
  owner_phone?: string;
  renter_id: string;
  renter_name?: string;
  renter_phone?: string;
  farm_id?: string;
  farm_name?: string;
  start_date: string;
  end_date: string;
  duration: number;
  pricing_unit: string;
  base_price: number;
  delivery_cost: number;
  operator_cost: number;
  security_deposit: number;
  total_price: number;
  delivery_requested: boolean;
  operator_requested: boolean;
  purpose?: string;
  farm_location?: string;
  notes?: string;
  status: 'PENDING' | 'PENDING_PAYMENT' | 'PAYMENT_SUBMITTED' | 'APPROVED' | 'REJECTED' | 'PAYMENT_REJECTED' | 'CANCELLED' | 'ACTIVE' | 'COMPLETED' | string;
  payment_status?: 'PENDING_PAYMENT' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | string;
  latest_payment?: PaymentRecord | null;
  owner_payment_details?: OwnerPaymentDetailsPublic | null;
  rejection_reason?: string;
  cancellation_reason?: string;
  created_at?: string;
  updated_at?: string;
}

export interface OwnerPaymentProfile {
  id: string;
  user_id: string;
  upi_id: string;
  account_name?: string;
  qr_code_image?: string;
  qr_code_url?: string;
  payment_instructions?: string;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
}

export interface OwnerPaymentProfileInput {
  upi_id: string;
  account_name?: string;
  payment_instructions?: string;
}

export interface OwnerPaymentDetailsPublic {
  owner_id: string;
  owner_name?: string;
  is_configured: boolean;
  upi_id?: string | null;
  account_name?: string | null;
  qr_code_url?: string | null;
  payment_instructions?: string | null;
}

export interface PaymentProofSubmitInput {
  transaction_reference: string;
  amount: number;
  notes?: string;
}

export interface PaymentVerificationActionInput {
  action: 'VERIFY' | 'REJECT';
  rejection_reason?: string;
}

export interface PaymentRecord {
  id: string;
  booking_id: string;
  payer_id: string;
  payer_name?: string;
  receiver_id: string;
  receiver_name?: string;
  amount: number;
  payment_method: string;
  transaction_reference: string;
  payment_proof_image: string;
  payment_proof_url: string;
  payment_status: 'PENDING' | 'SUBMITTED' | 'VERIFIED' | 'REJECTED' | string;
  submitted_at: string;
  verified_at?: string | null;
  verified_by?: string | null;
  rejection_reason?: string | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface BookedSlot {
  booking_id: string;
  start_date: string;
  end_date: string;
  status: string;
}

export interface CostEstimateInput {
  equipment_id: string;
  start_date: string;
  end_date: string;
  duration: number;
  delivery_requested?: boolean;
  operator_requested?: boolean;
}

export interface CostEstimateResponse {
  equipment_id: string;
  equipment_name: string;
  pricing_unit: string;
  duration: number;
  base_price: number;
  delivery_cost: number;
  operator_cost: number;
  security_deposit: number;
  total_price: number;
  currency: string;
}

export interface OwnerDashboardSummary {
  total_listings: number;
  active_listings: number;
  incoming_requests_pending: number;
  active_rentals: number;
  completed_rentals: number;
  total_earnings: number;
}

export interface RenterDashboardSummary {
  total_requests: number;
  pending_requests: number;
  active_rentals: number;
  completed_rentals: number;
  total_spent: number;
}

export interface EquipmentFilterParams {
  category?: string;
  search?: string;
  min_price?: number;
  max_price?: number;
  pricing_unit?: string;
  condition?: string;
  delivery_available?: boolean;
  operator_provided?: boolean;
  is_available?: boolean;
  lat?: number;
  lon?: number;
  max_distance_km?: number;
  sort_by?: 'price_asc' | 'price_desc' | 'distance' | 'newest';
}

