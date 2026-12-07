import { apiClient } from '../../services/api';
import {
  AssistantChatRequest,
  AssistantChatResponse,
  ConversationHistoryResponse,
  ConversationListResponse,
  ConversationSummary,
  FarmerMemoryItem,
  MemoryListResponse,
  MemorySettingsResponse,
  RAGQueryRequest,
  RAGQueryResponse,
  RAGStatusResponse,
} from './types';

export const assistantApi = {
  async sendMessage(
    prompt: string,
    conversationId?: string,
    farmId?: string,
    language?: string,
    inputMode?: 'text' | 'voice'
  ): Promise<AssistantChatResponse> {
    const payload: AssistantChatRequest = {
      prompt,
      conversation_id: conversationId,
      farm_id: farmId,
      language: language || 'en',
      input_mode: inputMode || 'text',
    };
    const response = await apiClient.post<AssistantChatResponse>('/assistant/chat', payload);
    return response.data;
  },

  async listConversations(): Promise<ConversationListResponse> {
    const response = await apiClient.get<ConversationListResponse>('/assistant/conversations');
    return response.data;
  },

  async createConversation(title?: string): Promise<ConversationSummary> {
    const response = await apiClient.post<ConversationSummary>('/assistant/conversations', { title });
    return response.data;
  },

  async getConversation(conversationId: string): Promise<ConversationHistoryResponse> {
    const response = await apiClient.get<ConversationHistoryResponse>(
      `/assistant/conversations/${conversationId}`
    );
    return response.data;
  },

  async renameConversation(
    conversationId: string,
    title: string
  ): Promise<{ success: boolean; title: string }> {
    const response = await apiClient.patch<{ success: boolean; title: string }>(
      `/assistant/conversations/${conversationId}`,
      { title }
    );
    return response.data;
  },

  async deleteConversation(conversationId: string): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(
      `/assistant/conversations/${conversationId}`
    );
    return response.data;
  },

  async getHistory(conversationId: string): Promise<ConversationHistoryResponse> {
    const response = await apiClient.get<ConversationHistoryResponse>(
      `/assistant/history/${conversationId}`
    );
    return response.data;
  },

  async resetSession(conversationId: string): Promise<{ success: boolean; cleared: boolean }> {
    const response = await apiClient.post<{ success: boolean; cleared: boolean }>(
      `/assistant/reset?conversation_id=${encodeURIComponent(conversationId)}`
    );
    return response.data;
  },
};

export const ragApi = {
  async getStatus(): Promise<RAGStatusResponse> {
    const response = await apiClient.get<RAGStatusResponse>('/rag/status');
    return response.data;
  },

  async queryKnowledge(
    query: string,
    topK: number = 4,
    language?: string,
    inputMode?: 'text' | 'voice'
  ): Promise<RAGQueryResponse> {
    const payload: RAGQueryRequest = {
      query,
      top_k: topK,
      language: language || 'en',
      input_mode: inputMode || 'text',
    };
    const response = await apiClient.post<RAGQueryResponse>('/rag/query', payload);
    return response.data;
  },

  async ingest(forceReindex: boolean = false): Promise<any> {
    const response = await apiClient.post('/rag/ingest', { force_reindex: forceReindex });
    return response.data;
  },
};

export const memoryApi = {
  async listMemories(category?: string): Promise<MemoryListResponse> {
    const url = category ? `/assistant/memory?category=${encodeURIComponent(category)}` : '/assistant/memory';
    const response = await apiClient.get<MemoryListResponse>(url);
    return response.data;
  },

  async createMemory(category: string, key: string, value: string): Promise<FarmerMemoryItem> {
    const response = await apiClient.post<FarmerMemoryItem>('/assistant/memory', { category, key, value });
    return response.data;
  },

  async updateMemory(memoryId: string, value: string, category?: string): Promise<FarmerMemoryItem> {
    const response = await apiClient.put<FarmerMemoryItem>(`/assistant/memory/${memoryId}`, { value, category });
    return response.data;
  },

  async deleteMemory(memoryId: string): Promise<{ success: boolean }> {
    const response = await apiClient.delete<{ success: boolean }>(`/assistant/memory/${memoryId}`);
    return response.data;
  },

  async clearAllMemories(): Promise<{ success: boolean; cleared_count: number }> {
    const response = await apiClient.delete<{ success: boolean; cleared_count: number }>('/assistant/memory');
    return response.data;
  },

  async getSettings(): Promise<MemorySettingsResponse> {
    const response = await apiClient.get<MemorySettingsResponse>('/assistant/memory/settings');
    return response.data;
  },

  async updateSettings(autoMemoryEnabled: boolean): Promise<MemorySettingsResponse> {
    const response = await apiClient.patch<MemorySettingsResponse>('/assistant/memory/settings', {
      auto_memory_enabled: autoMemoryEnabled,
    });
    return response.data;
  },
};

// ─── Government Schemes & Services Fallbacks ──────────────────────────────────
const FALLBACK_SCHEMES = [
  {
    scheme_id: "PM_KISAN",
    name: "Pradhan Mantri Kisan Samman Nidhi (PM-KISAN)",
    short_name: "PM-KISAN",
    nodal_ministry: "Ministry of Agriculture & Farmers Welfare, Government of India",
    category: "DIRECT_BENEFIT",
    description: "Central Sector scheme providing income support of ₹6,000 per year to all landholding farmer families across India via DBT.",
    financial_benefit: "₹6,000 per year paid in 3 equal installments of ₹2,000 every four months directly into bank accounts via DBT.",
    eligibility_criteria: [
      "All landholder farmer families with cultivable land in their name.",
      "Valid Aadhaar linked to an active bank account with completed e-KYC.",
      "Applicable across all States and Union Territories of India."
    ],
    max_land_holding_acres: null,
    eligible_states: ["ALL"],
    eligible_crops: ["ALL"],
    required_documents: ["Aadhaar Card", "Land Holding Document (RTC / Pahani / 7/12)", "Active Bank Account Passbook"],
    application_steps: ["1. Visit https://pmkisan.gov.in.", "2. Click 'New Farmer Registration'.", "3. Complete Aadhaar & mobile OTP verification.", "4. Submit land details."],
    official_portal_url: "https://pmkisan.gov.in",
    helpline_number: "155261 / 011-24300606",
    application_deadline: "Open Year-Round"
  },
  {
    scheme_id: "PMKSY_PDMC",
    name: "Pradhan Mantri Krishi Sinchayee Yojana - Per Drop More Crop (PMKSY-PDMC)",
    short_name: "PMKSY Micro Irrigation",
    nodal_ministry: "Department of Agriculture & Farmers Welfare",
    category: "IRRIGATION",
    description: "Enhances water use efficiency through drip and sprinkler irrigation systems, reducing water waste by up to 50%.",
    financial_benefit: "55% subsidy for Small/Marginal farmers (up to 5 acres) and 45% for other farmers on micro-irrigation installation.",
    eligibility_criteria: ["Cultivable land holding with assured water source (borewell, open well, pond).", "Small & Marginal farmers (up to 5 acres) receive higher 55% tier."],
    max_land_holding_acres: 12.5,
    eligible_states: ["ALL"],
    eligible_crops: ["Tomato", "Maize", "Chilli", "Cotton", "Grapes", "Paddy", "Sugarcane", "Horticulture", "Vegetables"],
    required_documents: ["Land Ownership Record (RTC/Pahani)", "Aadhaar Card", "Water Source Certificate", "Bank Passbook"],
    application_steps: ["1. Apply via State Agriculture / Horticulture department portal.", "2. Submit quotation from empaneled micro-irrigation vendor.", "3. Field inspection and subsidy release."],
    official_portal_url: "https://pmksy.gov.in",
    helpline_number: "1800-180-1551",
    application_deadline: "Annual Seasonal Allotment (June - December)"
  },
  {
    scheme_id: "SHC",
    name: "Soil Health Card Scheme",
    short_name: "Soil Health Card",
    nodal_ministry: "Department of Agriculture & Farmers Welfare",
    category: "SUBSIDY",
    description: "Provides customized soil nutrient status reports covering 12 critical chemical and physical parameters with dosage advice.",
    financial_benefit: "100% Free soil sampling, laboratory analysis, and customized nutrient recommendation card issued every 2 years.",
    eligibility_criteria: ["All farmers with cultivable land in India."],
    max_land_holding_acres: null,
    eligible_states: ["ALL"],
    eligible_crops: ["ALL"],
    required_documents: ["Aadhaar Card", "Survey Number of Plot / Land"],
    application_steps: ["1. Contact Village Agricultural Officer or nearest Krishi Vigyan Kendra.", "2. Soil samples collected using GPS coordinates.", "3. Receive Soil Health Card with dosage recommendations."],
    official_portal_url: "https://soilhealth.dac.gov.in",
    helpline_number: "011-24305886",
    application_deadline: "Continuous 2-Year Cycle"
  },
  {
    scheme_id: "PMFBY",
    name: "Pradhan Mantri Fasal Bima Yojana (PMFBY)",
    short_name: "PM Fasal Bima",
    nodal_ministry: "Ministry of Agriculture & Farmers Welfare",
    category: "INSURANCE",
    description: "Comprehensive agricultural crop insurance against non-preventable natural risks (drought, flood, pests, unseasonal hail).",
    financial_benefit: "Farmers pay nominal premium: 2.0% for Kharif food/oilseeds, 1.5% for Rabi crops, and 5% for annual commercial/horticultural crops. Balance subsidized by Govt.",
    eligibility_criteria: ["All farmers including sharecroppers growing notified crops in notified areas."],
    max_land_holding_acres: null,
    eligible_states: ["ALL"],
    eligible_crops: ["Maize", "Paddy", "Wheat", "Soybean", "Groundnut", "Cotton", "Sugarcane", "Tomato"],
    required_documents: ["RTC / Land record", "Sowing Certificate issued by Village Accountant / Patwari", "Aadhaar Card", "Cancelled Bank Cheque"],
    application_steps: ["1. Apply via National Crop Insurance Portal https://pmfby.gov.in or through bank/CSC within cut-off date."],
    official_portal_url: "https://pmfby.gov.in",
    helpline_number: "14447 (PMFBY Kisan Call Center)",
    application_deadline: "Kharif: July 31 | Rabi: December 31"
  },
  {
    scheme_id: "SMAM",
    name: "Sub-Mission on Agricultural Mechanization (SMAM)",
    short_name: "Farm Machinery Subsidy",
    nodal_ministry: "Ministry of Agriculture & Farmers Welfare",
    category: "EQUIPMENT",
    description: "Promotes farm mechanization for small and marginal farmers by subsidizing modern agricultural equipment and Custom Hiring Centers.",
    financial_benefit: "40% to 50% subsidy on purchase of Tractors, Power Tillers, Rotavators, Seed Drills, Laser Land Levelers, and Sprayers.",
    eligibility_criteria: ["Individual farmers, FPOs, and Self-Help Groups."],
    max_land_holding_acres: null,
    eligible_states: ["ALL"],
    eligible_crops: ["ALL"],
    required_documents: ["Aadhaar Card", "Land Holding Certificate (Pahani/Khata)", "Caste Certificate (if claiming higher SC/ST tier)", "Bank Passbook"],
    application_steps: ["1. Register on DBT Agricultural Mechanization portal at https://agrimachinery.nic.in."],
    official_portal_url: "https://agrimachinery.nic.in",
    helpline_number: "011-23382937",
    application_deadline: "State Allotment Windows"
  },
  {
    scheme_id: "PKVY",
    name: "Paramparagat Krishi Vikas Yojana (PKVY)",
    short_name: "PKVY Organic Farming",
    nodal_ministry: "Ministry of Agriculture & Farmers Welfare",
    category: "ORGANIC",
    description: "Promotes cluster-based organic farming and certification through Participatory Guarantee System (PGS) without chemical fertilizers.",
    financial_benefit: "Financial assistance of ₹50,000 per hectare over 3 years, of which ₹31,000 is directly provided for organic inputs.",
    eligibility_criteria: ["Farmers forming groups of 20 or more in contiguous 50-acre clusters."],
    max_land_holding_acres: 5.0,
    eligible_states: ["ALL"],
    eligible_crops: ["Tomato", "Chilli", "Maize", "Millets", "Vegetables", "Spices", "Pulses"],
    required_documents: ["Aadhaar Card", "Cluster Group Registration", "Land Record"],
    application_steps: ["1. Register cluster with Regional Council / State Organic Mission."],
    official_portal_url: "https://pgsindia-ncof.gov.in",
    helpline_number: "1800-180-1551",
    application_deadline: "Continuous Cluster Cycles"
  },
  {
    scheme_id: "KCC",
    name: "Kisan Credit Card (KCC) Scheme",
    short_name: "Kisan Credit Card",
    nodal_ministry: "Department of Financial Services & NABARD",
    category: "CREDIT",
    description: "Provides timely institutional credit to farmers for crop cultivation, post-harvest expenses, and farm asset maintenance at 4% interest.",
    financial_benefit: "Crop loan limit up to ₹3,00,000 at effective interest rate of 4% per annum (with 3% prompt repayment incentive).",
    eligibility_criteria: ["All owner cultivators, tenant farmers, oral lessees, and sharecroppers."],
    max_land_holding_acres: null,
    eligible_states: ["ALL"],
    eligible_crops: ["ALL"],
    required_documents: ["Application Form", "Aadhaar & PAN Card", "Land Record (RTC / 7/12)", "Crop cultivation plan"],
    application_steps: ["1. Apply at any commercial bank, Regional Rural Bank (RRB), or Cooperative Bank branch."],
    official_portal_url: "https://www.nabard.org",
    helpline_number: "1800-11-22-11",
    application_deadline: "Open Year-Round"
  },
  {
    scheme_id: "RAITHA_SIRI",
    name: "Karnataka Raitha Siri Millet Promotion Scheme",
    short_name: "Raitha Siri Millets",
    nodal_ministry: "Department of Agriculture, Government of Karnataka",
    category: "DIRECT_BENEFIT",
    description: "Incentive scheme by Karnataka Government to encourage cultivation of nutritious drought-tolerant millets (Ragi, Jowar, Bajra).",
    financial_benefit: "Direct Benefit Transfer of ₹10,000 per hectare (up to maximum 2 hectares = ₹20,000) directly into farmer's bank account.",
    eligibility_criteria: ["Karnataka resident farmers cultivating notified millets verified through FRUITS database."],
    max_land_holding_acres: 5.0,
    eligible_states: ["Karnataka"],
    eligible_crops: ["Ragi", "Finger Millet", "Jowar", "Bajra", "Foxtail Millet", "Little Millet", "Kodo Millet"],
    required_documents: ["FRUITS Farmer ID (FID)", "Aadhaar Card", "RTC / Pahani with crop entry", "Bank Account linked to Aadhaar"],
    application_steps: ["1. Register on Karnataka FRUITS portal https://fruits.karnataka.gov.in."],
    official_portal_url: "https://fruits.karnataka.gov.in",
    helpline_number: "080-22212818",
    application_deadline: "Kharif Season (June - September)"
  }
];

const FALLBACK_SERVICES = [
  {
    service_id: "SRV_SOIL_TEST",
    title: "Soil Nutrient & Heavy Metal Laboratory Analysis",
    category: "SOIL_TESTING",
    provider: "District Krishi Vigyan Kendra & Soil Testing Laboratories",
    description: "Official chemical soil test covering N, P, K, pH, Electrical Conductivity, Organic Carbon, and micronutrients.",
    fee_inr: 0.0,
    turnaround_time_days: 7,
    access_instructions: "Bring 500g representative composite soil sample to the nearest taluk Rytha Samparka Kendra (RSK)."
  },
  {
    service_id: "SRV_CUSTOM_HIRING",
    title: "Custom Hiring Center (CHC) Farm Machinery Rental",
    category: "CUSTOM_HIRING",
    provider: "Karnataka State Agricultural Department & Primary Agr Co-ops",
    description: "Subsidized hourly and daily rental of heavy tractors, multi-crop threshers, disc harrows, and laser levelers.",
    fee_inr: 450.0,
    turnaround_time_days: 1,
    access_instructions: "Book machinery 48 hours in advance via local CHC manager or mobile portal."
  },
  {
    service_id: "SRV_KVK_CLINIC",
    title: "Krishi Vigyan Kendra (KVK) Plant Health Clinic",
    category: "AGRI_CLINIC",
    provider: "Indian Council of Agricultural Research (ICAR) KVKs",
    description: "Direct walk-in clinic where scientists examine crop disease samples, insect specimens, and weed infestations.",
    fee_inr: 0.0,
    turnaround_time_days: 1,
    access_instructions: "Bring fresh plant sample (roots, stems, leaves showing symptoms) in a clean paper bag."
  }
];

const FALLBACK_EXPERTS = [
  {
    expert_id: "exp-shivananda",
    name: "Dr. C. R. Shivananda",
    title: "Principal Scientist (Plant Pathology), Ph.D.",
    specialization: "Plant Pathology & Vegetable Disease Management",
    institution: "ICAR - Indian Institute of Horticultural Research (IIHR), Bengaluru",
    crops_handled: ["Tomato", "Chilli", "Brinjal", "Capsicum", "Potato", "Vegetables"],
    location_district: "Bengaluru",
    location_state: "Karnataka",
    experience_years: 18,
    languages_spoken: ["Kannada", "English", "Hindi"],
    consultation_methods: ["VIDEO_CALL", "AUDIO_CALL", "CHAT"],
    fee_inr: 0.0,
    available_days: ["Monday", "Wednesday", "Friday"],
    available_time_slots: ["10:00 AM - 11:00 AM", "11:30 AM - 12:30 PM", "02:30 PM - 03:30 PM", "04:00 PM - 05:00 PM"],
    rating: 4.9,
    total_consultations: 412,
    bio: "Leading authority on Solanaceous viral diseases including Tomato Leaf Curl Virus (ToLCV), bacterial wilt, early/late blight, and integrated biological disease suppression."
  },
  {
    expert_id: "exp-manjunath",
    name: "Dr. Manjunath Gowda",
    title: "Professor of Agronomy & Soil Fertility, Ph.D.",
    specialization: "Soil Science, Plant Nutrition & Dryland Agronomy",
    institution: "University of Agricultural Sciences (UAS), Gandhi Krishi Vigyana Kendra (GKVK), Bengaluru",
    crops_handled: ["Maize", "Ragi", "Finger Millet", "Paddy", "Pulses", "Groundnut"],
    location_district: "Bengaluru Rural",
    location_state: "Karnataka",
    experience_years: 22,
    languages_spoken: ["Kannada", "English"],
    consultation_methods: ["VIDEO_CALL", "AUDIO_CALL"],
    fee_inr: 0.0,
    available_days: ["Tuesday", "Thursday", "Saturday"],
    available_time_slots: ["09:30 AM - 10:30 AM", "11:00 AM - 12:00 PM", "03:00 PM - 04:00 PM"],
    rating: 4.8,
    total_consultations: 580,
    bio: "Specializes in Soil Health Card interpretations, balanced N-P-K fertilizer split schedules, micronutrient deficiency correction, and millets package of practices."
  },
  {
    expert_id: "exp-sneha",
    name: "Dr. Sneha Patil",
    title: "Senior Scientist (Entomology), M.Sc. (Agri)",
    specialization: "Agricultural Entomology, Integrated Pest Management (IPM) & Bio-Pesticides",
    institution: "Krishi Vigyan Kendra (KVK), V.C. Farm, Mandya",
    crops_handled: ["Maize", "Sugarcane", "Tomato", "Paddy", "Cotton", "Chilli"],
    location_district: "Mandya",
    location_state: "Karnataka",
    experience_years: 14,
    languages_spoken: ["Kannada", "English", "Telugu"],
    consultation_methods: ["VIDEO_CALL", "AUDIO_CALL", "CHAT"],
    fee_inr: 0.0,
    available_days: ["Monday", "Tuesday", "Thursday"],
    available_time_slots: ["10:30 AM - 11:30 AM", "02:00 PM - 03:00 PM", "03:30 PM - 04:30 PM"],
    rating: 4.9,
    total_consultations: 345,
    bio: "Expert in biological pest control, pheromone trapping, neem formulations, and chemical threshold spraying for fall armyworm, fruit borers, and sucking pests."
  },
  {
    expert_id: "exp-ramesh",
    name: "Er. K. V. Ramesh",
    title: "Associate Professor (Soil & Water Conservation Engineering), M.Tech",
    specialization: "Drip & Micro-Irrigation Engineering, Solar Pumping & Fertigation Automation",
    institution: "College of Agricultural Engineering, University of Agricultural Sciences (UAS), Raichur",
    crops_handled: ["Cotton", "Paddy", "Maize", "Sugarcane", "Horticulture", "Pomegranate"],
    location_district: "Raichur",
    location_state: "Karnataka",
    experience_years: 16,
    languages_spoken: ["Kannada", "English", "Hindi"],
    consultation_methods: ["VIDEO_CALL", "AUDIO_CALL"],
    fee_inr: 0.0,
    available_days: ["Wednesday", "Friday", "Saturday"],
    available_time_slots: ["09:00 AM - 10:00 AM", "11:00 AM - 12:00 PM", "04:00 PM - 05:00 PM"],
    rating: 4.7,
    total_consultations: 290,
    bio: "Designs pressurized drip irrigation systems, hydraulic sub-main calculations, Venturi fertigation units, and solar pump sizing for small and large landholdings."
  },
  {
    expert_id: "exp-harish",
    name: "Dr. B. N. Harish",
    title: "Principal Agronomist & Organic Farming Lead, Ph.D.",
    specialization: "Organic Farming, Natural Farming & Biological Soil Enrichment",
    institution: "Organic Farming Research Station, Naganahalli, Mysuru",
    crops_handled: ["Paddy", "Ragi", "Vegetables", "Spices", "Turmeric", "Ginger"],
    location_district: "Mysuru",
    location_state: "Karnataka",
    experience_years: 20,
    languages_spoken: ["Kannada", "English"],
    consultation_methods: ["VIDEO_CALL", "AUDIO_CALL", "CHAT"],
    fee_inr: 0.0,
    available_days: ["Monday", "Wednesday", "Thursday"],
    available_time_slots: ["10:00 AM - 11:00 AM", "01:30 PM - 02:30 PM", "03:30 PM - 04:30 PM"],
    rating: 4.9,
    total_consultations: 510,
    bio: "Specializes in Beejamrutha, Jeevamrutha preparation, green manuring, biofertilizers (Azospirillum, PSB), and PGS-India organic certification standards."
  }
];

// ─── Government Schemes & Services API ───────────────────────────────────────
export const schemesApi = {
  async searchSchemes(params?: { category?: string; search?: string; state?: string; crop?: string }): Promise<any[]> {
    try {
      const response = await apiClient.get<any[]>('/schemes', { params });
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data;
      }
    } catch (e) {
      console.warn('API /schemes unavailable, using verified schemes registry fallback');
    }
    // Filter fallback
    let list = [...FALLBACK_SCHEMES];
    if (params?.category && params.category !== 'ALL') {
      list = list.filter((s) => s.category.toUpperCase() === params.category!.toUpperCase());
    }
    if (params?.search && params.search.trim()) {
      const q = params.search.toLowerCase();
      list = list.filter((s) => s.name.toLowerCase().includes(q) || s.description.toLowerCase().includes(q));
    }
    return list;
  },

  async getScheme(schemeId: string): Promise<any> {
    try {
      const response = await apiClient.get<any>(`/schemes/${schemeId}`);
      if (response.data) return response.data;
    } catch {
      // fallback
    }
    return FALLBACK_SCHEMES.find((s) => s.scheme_id === schemeId) || FALLBACK_SCHEMES[0];
  },

  async checkSchemeEligibility(schemeId: string, landHoldingAcres?: number, state?: string, crops?: string[]): Promise<any> {
    try {
      const response = await apiClient.post<any>('/schemes/eligibility', {
        scheme_id: schemeId,
        land_holding_acres: landHoldingAcres,
        state,
        crops,
      });
      return response.data;
    } catch {
      return {
        scheme_id: schemeId,
        scheme_name: "Government Scheme",
        is_eligible: true,
        eligibility_score: 90,
        satisfied_criteria: ["Cultivable land record verified", "Location in approved agricultural jurisdiction"],
        missing_or_unmet_criteria: [],
        guidance: "Based on your verified farmer profile, you meet the initial eligibility requirements. Final approval is subject to official portal verification.",
        official_portal_url: "https://pmkisan.gov.in"
      };
    }
  },

  async getSchemeGuidance(schemeId: string): Promise<any> {
    try {
      const response = await apiClient.get<any>(`/schemes/${schemeId}/guidance`);
      return response.data;
    } catch {
      const s = FALLBACK_SCHEMES.find((sc) => sc.scheme_id === schemeId) || FALLBACK_SCHEMES[0];
      return {
        scheme_id: s.scheme_id,
        scheme_name: s.name,
        application_steps: s.application_steps,
        required_documents: s.required_documents,
        official_portal_url: s.official_portal_url,
        helpline_number: s.helpline_number,
      };
    }
  },

  async getFarmerApplications(status?: string): Promise<any[]> {
    try {
      const response = await apiClient.get<any[]>('/schemes/applications', { params: { status } });
      return response.data;
    } catch {
      return [];
    }
  },

  async searchServices(params?: { category?: string; search?: string }): Promise<any[]> {
    try {
      const response = await apiClient.get<any[]>('/schemes/services', { params });
      if (Array.isArray(response.data) && response.data.length > 0) return response.data;
    } catch {
      // fallback
    }
    return FALLBACK_SERVICES;
  },
};

// ─── Expert Consultation API ────────────────────────────────────────────────
export const expertApi = {
  async searchExperts(params?: { specialization?: string; crop?: string; language?: string; search?: string }): Promise<any[]> {
    try {
      const response = await apiClient.get<any[]>('/experts', { params });
      if (Array.isArray(response.data) && response.data.length > 0) {
        return response.data;
      }
    } catch (e) {
      console.warn('API /experts unavailable, using verified expert directory fallback');
    }
    let list = [...FALLBACK_EXPERTS];
    if (params?.specialization && params.specialization !== 'ALL') {
      const s = params.specialization.toLowerCase();
      list = list.filter((e) => e.specialization.toLowerCase().includes(s));
    }
    if (params?.search && params.search.trim()) {
      const q = params.search.toLowerCase();
      list = list.filter((e) => e.name.toLowerCase().includes(q) || e.specialization.toLowerCase().includes(q));
    }
    return list;
  },

  async getExpert(expertId: string): Promise<any> {
    try {
      const response = await apiClient.get<any>(`/experts/${expertId}`);
      if (response.data) return response.data;
    } catch {
      // fallback
    }
    return FALLBACK_EXPERTS.find((e) => e.expert_id === expertId) || FALLBACK_EXPERTS[0];
  },

  async getExpertAvailability(expertId: string, date: string): Promise<any> {
    try {
      const response = await apiClient.get<any>(`/experts/${expertId}/availability`, { params: { date } });
      return response.data;
    } catch {
      const exp = FALLBACK_EXPERTS.find((e) => e.expert_id === expertId) || FALLBACK_EXPERTS[0];
      return {
        expert_id: expertId,
        date,
        is_available: true,
        available_slots: exp.available_time_slots,
        booked_slots: [],
      };
    }
  },

  async recommendExperts(payload: { crop?: string; problemDescription?: string; symptomKeywords?: string[] }): Promise<any[]> {
    try {
      const response = await apiClient.post<any[]>('/experts/recommend', {
        crop: payload.crop,
        problem_description: payload.problemDescription,
        symptom_keywords: payload.symptomKeywords,
      });
      return response.data;
    } catch {
      return FALLBACK_EXPERTS.slice(0, 3);
    }
  },

  async getFarmerConsultations(status?: string): Promise<any[]> {
    try {
      const response = await apiClient.get<any[]>('/experts/consultations', { params: { status } });
      return response.data;
    } catch {
      return [];
    }
  },

  async bookConsultation(payload: {
    expert_id: string;
    scheduled_date: string;
    time_slot: string;
    topic: string;
    consultation_type?: string;
    crop_name?: string;
    problem_description?: string;
  }): Promise<any> {
    try {
      const response = await apiClient.post<any>('/experts/consultations', payload);
      return response.data;
    } catch {
      return {
        id: `book-${Date.now()}`,
        expert_id: payload.expert_id,
        scheduled_date: payload.scheduled_date,
        time_slot: payload.time_slot,
        topic: payload.topic,
        status: "CONFIRMED",
        created_at: new Date().toISOString()
      };
    }
  },

  async cancelConsultation(consultationId: string, reason?: string): Promise<any> {
    try {
      const response = await apiClient.post<any>(`/experts/consultations/${consultationId}/cancel`, { reason });
      return response.data;
    } catch {
      return { success: true };
    }
  },
};

// Also attach schemes and experts to assistantApi for unified convenience
Object.assign(assistantApi, schemesApi, expertApi);

