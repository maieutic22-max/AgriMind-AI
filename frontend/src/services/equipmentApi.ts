import { apiClient } from './api';
import {
  EquipmentItem,
  EquipmentCreateInput,
  EquipmentUpdateInput,
  EquipmentCategoryCount,
  BookingRequestInput,
  BookingRecord,
  BookedSlot,
  CostEstimateInput,
  CostEstimateResponse,
  OwnerDashboardSummary,
  RenterDashboardSummary,
  EquipmentFilterParams,
  OwnerPaymentProfile,
  OwnerPaymentProfileInput,
  OwnerPaymentDetailsPublic,
  PaymentProofSubmitInput,
  PaymentRecord,
} from '../types/equipment';

const STORAGE_EQUIPMENT_KEY = 'agrimind_equipment_cache';
const STORAGE_BOOKINGS_KEY = 'agrimind_equipment_bookings_cache';

const INITIAL_FALLBACK_EQUIPMENT: EquipmentItem[] = [
  {
    id: 'ee000001-0000-0000-0000-000000000001',
    owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
    owner_name: 'Ramesh Patil',
    owner_phone: '+91 98221 45678',
    name: 'Mahindra 575 DI Tractor (45 HP)',
    category: 'Tractor',
    description: 'High-efficiency 45 HP diesel utility tractor with dual-clutch transmission. Ideal for primary and secondary tillage, rotavator operations, and trailer haulage.',
    brand: 'Mahindra',
    model_name: '575 DI Sarpanch',
    manufacturing_year: 2022,
    image_url: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80',
    rental_price: 800,
    pricing_unit: 'hour',
    security_deposit: 2000,
    condition: 'Excellent',
    location_name: 'Dindori Rural, Nashik',
    latitude: 20.2014,
    longitude: 73.8344,
    delivery_available: true,
    delivery_charge: 300,
    operator_provided: true,
    operator_charge: 150,
    is_available: true,
    min_rental_duration: 2,
    max_rental_duration: 48,
    distance_km: 4.2,
    rating: 4.9,
    total_bookings_count: 14,
  },
  {
    id: 'ee000001-0000-0000-0000-000000000002',
    owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
    owner_name: 'Kisan Cooperative Pool',
    owner_phone: '+91 98220 22334',
    name: 'Shaktiman Regular Rotavator (6 Feet)',
    category: 'Rotavator',
    description: 'Heavy-duty 42-blade rotary tiller for fine seedbed preparation. Incorporates crop residues cleanly into soil, enhancing moisture retention.',
    brand: 'Shaktiman',
    model_name: 'SRT-6',
    manufacturing_year: 2023,
    image_url: 'https://images.unsplash.com/photo-1589923188900-85dae523342b?auto=format&fit=crop&w=800&q=80',
    rental_price: 450,
    pricing_unit: 'hour',
    security_deposit: 1000,
    condition: 'Excellent',
    location_name: 'Pimpalgaon Baswant, Nashik',
    latitude: 20.1700,
    longitude: 73.9800,
    delivery_available: true,
    delivery_charge: 200,
    operator_provided: false,
    operator_charge: 0,
    is_available: true,
    min_rental_duration: 2,
    max_rental_duration: 24,
    distance_km: 7.8,
    rating: 4.8,
    total_bookings_count: 9,
  },
  {
    id: 'ee000001-0000-0000-0000-000000000003',
    owner_id: '33333333-aaaa-bbbb-cccc-000000000003',
    owner_name: 'Sanjay Deshmukh',
    owner_phone: '+91 98225 67890',
    name: 'Claas Crop Tiger 30 Combine Harvester',
    category: 'Harvester',
    description: 'Compact track combine harvester specialized for paddy, maize, and soybean harvesting in damp soils. Minimizes grain shatter loss.',
    brand: 'Claas',
    model_name: 'Crop Tiger 30 Terra Trac',
    manufacturing_year: 2021,
    image_url: 'https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=800&q=80',
    rental_price: 2200,
    pricing_unit: 'hour',
    security_deposit: 5000,
    condition: 'Good',
    location_name: 'Niphad, Nashik',
    latitude: 20.0811,
    longitude: 74.1089,
    delivery_available: true,
    delivery_charge: 800,
    operator_provided: true,
    operator_charge: 300,
    is_available: true,
    min_rental_duration: 3,
    max_rental_duration: 72,
    distance_km: 12.5,
    rating: 4.7,
    total_bookings_count: 6,
  },
  {
    id: 'ee000001-0000-0000-0000-000000000004',
    owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
    owner_name: 'Sahyadri Agrotech Hub',
    owner_phone: '+91 98227 12345',
    name: 'DJI Agras T40 Agricultural Drone',
    category: 'Agricultural Drone',
    description: '40 kg spraying payload drone equipped with omnidirectional radar and dual atomized centrifugal spray discs. Performs ultra-precise crop foliar sprays.',
    brand: 'DJI',
    model_name: 'Agras T40',
    manufacturing_year: 2024,
    image_url: 'https://images.unsplash.com/photo-1527977966376-1c8408f9f108?auto=format&fit=crop&w=800&q=80',
    rental_price: 500,
    pricing_unit: 'acre',
    security_deposit: 3000,
    condition: 'Excellent',
    location_name: 'Nashik Road Tech Hub',
    latitude: 19.9500,
    longitude: 73.8400,
    delivery_available: true,
    delivery_charge: 400,
    operator_provided: true,
    operator_charge: 100,
    is_available: true,
    min_rental_duration: 2,
    max_rental_duration: 50,
    distance_km: 8.5,
    rating: 5.0,
    total_bookings_count: 22,
  },
];

const INITIAL_FALLBACK_BOOKINGS: BookingRecord[] = [
  {
    id: 'bb000001-0000-0000-0000-000000000001',
    equipment_id: 'ee000001-0000-0000-0000-000000000001',
    equipment_name: 'Mahindra 575 DI Tractor (45 HP)',
    equipment_category: 'Tractor',
    equipment_image_url: 'https://images.unsplash.com/photo-1592982537447-7440770cbfc9?auto=format&fit=crop&w=800&q=80',
    owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
    owner_name: 'Ramesh Patil',
    owner_phone: '+91 98221 45678',
    renter_id: '22222222-aaaa-bbbb-cccc-000000000002',
    renter_name: 'Balram Patil',
    renter_phone: '+91 98765 43210',
    start_date: '2026-11-28T08:00:00Z',
    end_date: '2026-11-28T14:00:00Z',
    duration: 6,
    pricing_unit: 'hour',
    base_price: 4800,
    delivery_cost: 300,
    operator_cost: 900,
    security_deposit: 2000,
    total_price: 6000,
    delivery_requested: true,
    operator_requested: true,
    purpose: 'Primary tillage and deep soil loosening for Kharif sowing',
    farm_location: 'Dindori Farm 1, Gat No. 42',
    notes: 'Field gate is on eastern roadside',
    status: 'APPROVED',
    created_at: '2026-11-22T10:00:00Z',
  },
  {
    id: 'bb000001-0000-0000-0000-000000000002',
    equipment_id: 'ee000001-0000-0000-0000-000000000004',
    equipment_name: 'DJI Agras T40 Agricultural Drone',
    equipment_category: 'Agricultural Drone',
    equipment_image_url: 'https://images.unsplash.com/photo-1527977966376-1c8408f9f108?auto=format&fit=crop&w=800&q=80',
    owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
    owner_name: 'Sahyadri Agrotech Hub',
    owner_phone: '+91 98227 12345',
    renter_id: '22222222-aaaa-bbbb-cccc-000000000002',
    renter_name: 'Balram Patil',
    renter_phone: '+91 98765 43210',
    start_date: '2026-12-02T07:00:00Z',
    end_date: '2026-12-02T11:00:00Z',
    duration: 5,
    pricing_unit: 'acre',
    base_price: 2500,
    delivery_cost: 400,
    operator_cost: 500,
    security_deposit: 3000,
    total_price: 3400,
    delivery_requested: true,
    operator_requested: true,
    purpose: 'Targeted micronutrient foliar spray',
    farm_location: 'Dindori Farm 2',
    notes: 'Early morning flight preferred before wind speed picks up',
    status: 'PENDING',
    created_at: '2026-11-23T11:00:00Z',
  },
];

function getStoredEquipment(): EquipmentItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_EQUIPMENT_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_EQUIPMENT_KEY, JSON.stringify(INITIAL_FALLBACK_EQUIPMENT));
      return INITIAL_FALLBACK_EQUIPMENT;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_FALLBACK_EQUIPMENT;
  }
}

function saveStoredEquipment(items: EquipmentItem[]): void {
  try {
    localStorage.setItem(STORAGE_EQUIPMENT_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

function getStoredBookings(): BookingRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_BOOKINGS_KEY);
    if (!raw) {
      localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(INITIAL_FALLBACK_BOOKINGS));
      return INITIAL_FALLBACK_BOOKINGS;
    }
    return JSON.parse(raw);
  } catch {
    return INITIAL_FALLBACK_BOOKINGS;
  }
}

function saveStoredBookings(items: BookingRecord[]): void {
  try {
    localStorage.setItem(STORAGE_BOOKINGS_KEY, JSON.stringify(items));
  } catch {
    // ignore
  }
}

export const equipmentApi = {
  /**
   * Fetch category list with machine counts
   */
  async getCategories(): Promise<EquipmentCategoryCount[]> {
    try {
      const response = await apiClient.get<EquipmentCategoryCount[]>('/equipment/categories');
      return response.data;
    } catch {
      const items = getStoredEquipment();
      const categories = [
        'Tractor',
        'Harvester',
        'Rotavator',
        'Seed Drill',
        'Cultivator',
        'Sprayer',
        'Thresher',
        'Irrigation Equipment',
        'Transplanter',
        'Agricultural Drone',
        'Other Equipment',
      ];
      return categories.map((cat) => ({
        category: cat,
        count: items.filter((i) => i.category === cat && i.is_available).length,
      }));
    }
  },

  /**
   * Search and filter equipment listings
   */
  async listEquipment(params?: EquipmentFilterParams): Promise<EquipmentItem[]> {
    try {
      const response = await apiClient.get<EquipmentItem[]>('/equipment', { params });
      return response.data;
    } catch {
      let items = getStoredEquipment();
      if (params) {
        if (params.category && params.category !== 'all') {
          items = items.filter((i) => i.category.toLowerCase().includes(params.category!.toLowerCase()));
        }
        if (params.search) {
          const s = params.search.toLowerCase();
          items = items.filter(
            (i) =>
              i.name.toLowerCase().includes(s) ||
              (i.brand && i.brand.toLowerCase().includes(s)) ||
              (i.model_name && i.model_name.toLowerCase().includes(s)) ||
              i.location_name.toLowerCase().includes(s)
          );
        }
        if (params.pricing_unit) {
          items = items.filter((i) => i.pricing_unit === params.pricing_unit);
        }
        if (params.condition) {
          items = items.filter((i) => i.condition.toLowerCase() === params.condition!.toLowerCase());
        }
        if (params.delivery_available !== undefined) {
          items = items.filter((i) => i.delivery_available === params.delivery_available);
        }
        if (params.operator_provided !== undefined) {
          items = items.filter((i) => i.operator_provided === params.operator_provided);
        }
        if (params.min_price !== undefined) {
          items = items.filter((i) => i.rental_price >= params.min_price!);
        }
        if (params.max_price !== undefined) {
          items = items.filter((i) => i.rental_price <= params.max_price!);
        }
        if (params.sort_by === 'price_asc') {
          items.sort((a, b) => a.rental_price - b.rental_price);
        } else if (params.sort_by === 'price_desc') {
          items.sort((a, b) => b.rental_price - a.rental_price);
        }
      }
      return items;
    }
  },

  /**
   * Retrieve listings owned by the authenticated user
   */
  async getMyListings(): Promise<EquipmentItem[]> {
    try {
      const response = await apiClient.get<EquipmentItem[]>('/equipment/my-listings');
      return response.data;
    } catch {
      return getStoredEquipment();
    }
  },

  /**
   * Get equipment detail
   */
  async getEquipmentDetail(id: string, lat?: number, lon?: number): Promise<EquipmentItem> {
    try {
      const response = await apiClient.get<EquipmentItem>(`/equipment/${id}`, {
        params: { lat, lon },
      });
      return response.data;
    } catch {
      const found = getStoredEquipment().find((e) => e.id === id);
      if (!found) throw new Error('Equipment not found');
      return found;
    }
  },

  /**
   * Create new equipment listing
   */
  async createEquipment(payload: EquipmentCreateInput): Promise<EquipmentItem> {
    try {
      const response = await apiClient.post<EquipmentItem>('/equipment', payload);
      return response.data;
    } catch {
      const items = getStoredEquipment();
      const newItem: EquipmentItem = {
        ...payload,
        id: 'ee' + Math.random().toString(36).substring(2, 9),
        owner_id: '11111111-aaaa-bbbb-cccc-000000000001',
        owner_name: 'You (Owner)',
        owner_phone: '+91 98765 43210',
        security_deposit: payload.security_deposit || 0,
        condition: payload.condition || 'Good',
        delivery_charge: payload.delivery_charge || 0,
        operator_charge: payload.operator_charge || 0,
        min_rental_duration: payload.min_rental_duration || 1,
        is_available: true,
        rating: 5.0,
        total_bookings_count: 0,
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      items.unshift(newItem);
      saveStoredEquipment(items);
      return newItem;
    }
  },

  /**
   * Update equipment listing
   */
  async updateEquipment(id: string, payload: EquipmentUpdateInput): Promise<EquipmentItem> {
    try {
      const response = await apiClient.put<EquipmentItem>(`/equipment/${id}`, payload);
      return response.data;
    } catch {
      const items = getStoredEquipment();
      const index = items.findIndex((e) => e.id === id);
      if (index === -1) throw new Error('Equipment not found');
      items[index] = { ...items[index], ...payload, updated_at: new Date().toISOString() };
      saveStoredEquipment(items);
      return items[index];
    }
  },

  /**
   * Delete equipment listing
   */
  async deleteEquipment(id: string): Promise<void> {
    try {
      await apiClient.delete(`/equipment/${id}`);
    } catch {
      const items = getStoredEquipment().filter((e) => e.id !== id);
      saveStoredEquipment(items);
    }
  },

  /**
   * Get confirmed booked time slots
   */
  async getBookedSlots(equipmentId: string): Promise<BookedSlot[]> {
    try {
      const response = await apiClient.get<BookedSlot[]>(`/equipment/${equipmentId}/booked-slots`);
      return response.data;
    } catch {
      const bookings = getStoredBookings().filter(
        (b) => b.equipment_id === equipmentId && (b.status === 'APPROVED' || b.status === 'ACTIVE')
      );
      return bookings.map((b) => ({
        booking_id: b.id,
        start_date: b.start_date,
        end_date: b.end_date,
        status: b.status,
      }));
    }
  },

  /**
   * Preview rental cost breakdown
   */
  async estimateCost(payload: CostEstimateInput): Promise<CostEstimateResponse> {
    try {
      const response = await apiClient.post<CostEstimateResponse>('/equipment/estimate-cost', payload);
      return response.data;
    } catch {
      const eq = getStoredEquipment().find((e) => e.id === payload.equipment_id);
      const base = eq ? eq.rental_price * payload.duration : 500 * payload.duration;
      const delivery = payload.delivery_requested && eq ? eq.delivery_charge : 0;
      const operator = payload.operator_requested && eq ? eq.operator_charge * payload.duration : 0;
      const deposit = eq ? eq.security_deposit : 0;
      return {
        equipment_id: payload.equipment_id,
        equipment_name: eq?.name || 'Equipment',
        pricing_unit: eq?.pricing_unit || 'hour',
        duration: payload.duration,
        base_price: base,
        delivery_cost: delivery,
        operator_cost: operator,
        security_deposit: deposit,
        total_price: base + delivery + operator,
        currency: 'INR',
      };
    }
  },

  /**
   * Submit rental booking request
   */
  async createBooking(payload: BookingRequestInput): Promise<BookingRecord> {
    try {
      const response = await apiClient.post<BookingRecord>('/equipment/bookings', payload);
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      const eq = getStoredEquipment().find((e) => e.id === payload.equipment_id);
      const base = eq ? eq.rental_price * payload.duration : 500 * payload.duration;
      const delivery = payload.delivery_requested && eq ? eq.delivery_charge : 0;
      const operator = payload.operator_requested && eq ? eq.operator_charge * payload.duration : 0;
      const deposit = eq ? eq.security_deposit : 0;

      const newBooking: BookingRecord = {
        id: 'bb' + Math.random().toString(36).substring(2, 9),
        equipment_id: payload.equipment_id,
        equipment_name: eq?.name || 'Agricultural Equipment',
        equipment_category: eq?.category || 'Machinery',
        equipment_image_url: eq?.image_url,
        owner_id: eq?.owner_id || 'owner_default',
        owner_name: eq?.owner_name || 'Owner',
        owner_phone: eq?.owner_phone,
        renter_id: 'renter_current',
        renter_name: 'You (Farmer)',
        farm_id: payload.farm_id,
        start_date: payload.start_date,
        end_date: payload.end_date,
        duration: payload.duration,
        pricing_unit: payload.pricing_unit || eq?.pricing_unit || 'hour',
        base_price: base,
        delivery_cost: delivery,
        operator_cost: operator,
        security_deposit: deposit,
        total_price: base + delivery + operator,
        delivery_requested: payload.delivery_requested,
        operator_requested: payload.operator_requested,
        purpose: payload.purpose,
        farm_location: payload.farm_location,
        notes: payload.notes,
        status: 'PENDING',
        created_at: new Date().toISOString(),
      };
      bookings.unshift(newBooking);
      saveStoredBookings(bookings);
      return newBooking;
    }
  },

  /**
   * Get farmer's outgoing rental requests
   */
  async getMyBookings(): Promise<BookingRecord[]> {
    try {
      const response = await apiClient.get<BookingRecord[]>('/equipment/bookings/my-requests');
      return response.data;
    } catch {
      return getStoredBookings();
    }
  },

  /**
   * Get owner's incoming rental requests
   */
  async getOwnerRequests(): Promise<BookingRecord[]> {
    try {
      const response = await apiClient.get<BookingRecord[]>('/equipment/bookings/owner-requests');
      return response.data;
    } catch {
      return getStoredBookings();
    }
  },

  /**
   * Owner approves booking request
   */
  async approveBooking(bookingId: string): Promise<BookingRecord> {
    try {
      const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/approve`);
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      const b = bookings.find((x) => x.id === bookingId);
      if (b) {
        b.status = 'APPROVED';
        b.updated_at = new Date().toISOString();
        saveStoredBookings(bookings);
        return b;
      }
      throw new Error('Booking not found');
    }
  },

  /**
   * Owner rejects booking request
   */
  async rejectBooking(bookingId: string, reason?: string): Promise<BookingRecord> {
    try {
      const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/reject`, {
        status: 'REJECTED',
        reason,
      });
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      const b = bookings.find((x) => x.id === bookingId);
      if (b) {
        b.status = 'REJECTED';
        b.rejection_reason = reason;
        b.updated_at = new Date().toISOString();
        saveStoredBookings(bookings);
        return b;
      }
      throw new Error('Booking not found');
    }
  },

  /**
   * Renter or owner cancels booking request
   */
  async cancelBooking(bookingId: string, reason?: string): Promise<BookingRecord> {
    try {
      const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/cancel`, {
        status: 'CANCELLED',
        reason,
      });
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      const b = bookings.find((x) => x.id === bookingId);
      if (b) {
        b.status = 'CANCELLED';
        b.cancellation_reason = reason;
        b.updated_at = new Date().toISOString();
        saveStoredBookings(bookings);
        return b;
      }
      throw new Error('Booking not found');
    }
  },

  /**
   * Complete booking
   */
  async completeBooking(bookingId: string): Promise<BookingRecord> {
    try {
      const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/complete`);
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      const b = bookings.find((x) => x.id === bookingId);
      if (b) {
        b.status = 'COMPLETED';
        b.updated_at = new Date().toISOString();
        saveStoredBookings(bookings);
        return b;
      }
      throw new Error('Booking not found');
    }
  },

  /**
   * Owner analytics dashboard summary
   */
  async getOwnerDashboard(): Promise<OwnerDashboardSummary> {
    try {
      const response = await apiClient.get<OwnerDashboardSummary>('/equipment/dashboard/owner');
      return response.data;
    } catch {
      const eq = getStoredEquipment();
      const bookings = getStoredBookings();
      return {
        total_listings: eq.length,
        active_listings: eq.filter((e) => e.is_available).length,
        incoming_requests_pending: bookings.filter((b) => b.status === 'PENDING').length,
        active_rentals: bookings.filter((b) => b.status === 'APPROVED' || b.status === 'ACTIVE').length,
        completed_rentals: bookings.filter((b) => b.status === 'COMPLETED').length,
        total_earnings: bookings
          .filter((b) => b.status === 'COMPLETED')
          .reduce((sum, b) => sum + b.total_price, 0),
      };
    }
  },

  /**
   * Renter analytics dashboard summary
   */
  async getRenterDashboard(): Promise<RenterDashboardSummary> {
    try {
      const response = await apiClient.get<RenterDashboardSummary>('/equipment/dashboard/renter');
      return response.data;
    } catch {
      const bookings = getStoredBookings();
      return {
        total_requests: bookings.length,
        pending_requests: bookings.filter((b) => b.status === 'PENDING' || b.status === 'PENDING_PAYMENT').length,
        active_rentals: bookings.filter((b) => b.status === 'APPROVED' || b.status === 'ACTIVE').length,
        completed_rentals: bookings.filter((b) => b.status === 'COMPLETED').length,
        total_spent: bookings
          .filter((b) => ['APPROVED', 'ACTIVE', 'COMPLETED'].includes(b.status))
          .reduce((sum, b) => sum + b.total_price, 0),
      };
    }
  },

  /**
   * Get owner payment profile
   */
  async getOwnerPaymentProfile(): Promise<OwnerPaymentProfile> {
    const response = await apiClient.get<OwnerPaymentProfile>('/equipment/payment-profile');
    return response.data;
  },

  /**
   * Save / update owner payment profile
   */
  async saveOwnerPaymentProfile(data: OwnerPaymentProfileInput): Promise<OwnerPaymentProfile> {
    const response = await apiClient.post<OwnerPaymentProfile>('/equipment/payment-profile', data);
    return response.data;
  },

  /**
   * Upload owner UPI QR code image
   */
  async uploadOwnerQrCode(file: File): Promise<OwnerPaymentProfile> {
    const formData = new FormData();
    formData.append('file', file);
    const response = await apiClient.post<OwnerPaymentProfile>('/equipment/payment-profile/upload-qr', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  /**
   * Public: Get owner payment details for a booking
   */
  async getOwnerPaymentDetails(ownerId: string): Promise<OwnerPaymentDetailsPublic> {
    const response = await apiClient.get<OwnerPaymentDetailsPublic>(`/equipment/owner-payment-details/${ownerId}`);
    return response.data;
  },

  /**
   * Renter submits manual UPI payment proof
   */
  async submitPaymentProof(
    bookingId: string,
    input: PaymentProofSubmitInput,
    receiptFile: File
  ): Promise<PaymentRecord> {
    const formData = new FormData();
    formData.append('transaction_reference', input.transaction_reference);
    formData.append('amount', input.amount.toString());
    if (input.notes) formData.append('notes', input.notes);
    formData.append('file', receiptFile);

    const response = await apiClient.post<PaymentRecord>(
      `/equipment/bookings/${bookingId}/payment-proof`,
      formData,
      { headers: { 'Content-Type': 'multipart/form-data' } }
    );
    return response.data;
  },

  /**
   * Get payment details for a booking
   */
  async getBookingPayment(bookingId: string): Promise<PaymentRecord> {
    const response = await apiClient.get<PaymentRecord>(`/equipment/bookings/${bookingId}/payment`);
    return response.data;
  },

  /**
   * Owner verifies payment and approves booking
   */
  async verifyPayment(bookingId: string): Promise<BookingRecord> {
    const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/verify-payment`);
    return response.data;
  },

  /**
   * Owner rejects payment proof with reason
   */
  async rejectPayment(bookingId: string, reason: string): Promise<BookingRecord> {
    const response = await apiClient.put<BookingRecord>(`/equipment/bookings/${bookingId}/reject-payment`, {
      action: 'REJECT',
      rejection_reason: reason,
    });
    return response.data;
  },

  /**
   * Owner gets pending payments requiring verification
   */
  async getPendingOwnerVerifications(): Promise<BookingRecord[]> {
    const response = await apiClient.get<BookingRecord[]>('/equipment/dashboard/owner-verifications');
    return response.data;
  },
};

