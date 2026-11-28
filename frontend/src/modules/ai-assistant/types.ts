export interface ToolExecution {
  tool: string;
  status: 'SUCCESS' | 'FAILED' | string;
  parameters?: Record<string, any>;
  result?: Record<string, any>;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  speechText?: string;
  language?: string;
  inputMode?: 'text' | 'voice';
  toolsExecuted?: ToolExecution[];
  citations?: RAGCitation[];
  createdAt: string;
}

export interface AssistantChatRequest {
  prompt: string;
  conversation_id?: string;
  farm_id?: string;
  language?: string;
  input_mode?: 'text' | 'voice';
}

export interface AssistantChatData {
  conversation_id: string;
  reply: string;
  speech_text?: string;
  language?: string;
  input_mode?: 'text' | 'voice';
  tools_executed: ToolExecution[];
  citations?: RAGCitation[];
  provider: string;
  created_at: string;
}

export interface AssistantChatResponse {
  success: boolean;
  data: AssistantChatData;
  message: string;
}

export interface ConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

export interface ConversationListResponse {
  success: boolean;
  conversations: ConversationSummary[];
  total: number;
}

export interface ConversationHistoryResponse {
  success: boolean;
  conversation_id: string;
  title?: string;
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    tools_executed?: ToolExecution[];
    citations?: RAGCitation[];
    created_at: string;
  }>;
  total_messages: number;
}

// ─── Farmer Memory Types (Member 4 - D29) ──────────────────────────────────

export interface FarmerMemoryItem {
  id: string;
  user_id: string;
  category: string;
  key: string;
  value: string;
  source_conversation_id?: string;
  confidence: number;
  verification_status: string;
  created_at?: string;
  updated_at?: string;
}

export interface MemoryListResponse {
  success: boolean;
  memories: FarmerMemoryItem[];
  total: number;
  categories: Record<string, FarmerMemoryItem[]>;
}

export interface MemorySettingsResponse {
  user_id: string;
  auto_memory_enabled: boolean;
  updated_at?: string;
}

// ─── RAG Knowledge Types (Member 4 - D28) ──────────────────────────────────

export interface RAGCitation {
  doc_name: string;
  page_number: number;
  chunk_id: string;
  chunk_text: string;
  similarity_score: number;
}

export interface RAGQueryRequest {
  query: string;
  top_k?: number;
  score_threshold?: number;
  language?: string;
  input_mode?: 'text' | 'voice';
}

export interface RAGQueryResponse {
  success: boolean;
  query: string;
  answer: string;
  speech_text?: string;
  language?: string;
  citations: RAGCitation[];
  model: string;
  confidence: number;
  is_abstained: boolean;
  retrieved_chunks_count: number;
}

export interface RAGStatusResponse {
  success: boolean;
  is_indexed: boolean;
  index_path: string;
  total_chunks: number;
  total_pdfs: number;
  embedding_model: string;
  last_ingested_at?: string;
  docs_dir: string;
}

// ─── Government Schemes & Services Types ────────────────────────────────────

export interface GovernmentScheme {
  scheme_id: string;
  name: string;
  short_name: string;
  nodal_ministry: string;
  category: string;
  description: string;
  financial_benefit: string;
  eligibility_criteria: string[];
  max_land_holding_acres?: number;
  eligible_states: string[];
  eligible_crops: string[];
  required_documents: string[];
  application_steps: string[];
  official_portal_url: string;
  helpline_number?: string;
  application_deadline?: string;
}

export interface SchemeEligibilityResult {
  scheme_id: string;
  scheme_name: string;
  is_eligible: boolean;
  eligibility_summary: string;
  satisfied_criteria: string[];
  unsatisfied_criteria: string[];
  missing_farmer_data: string[];
  recommended_action: string;
  disclaimer: string;
}

export interface SchemeApplication {
  id: string;
  user_id: string;
  scheme_id: string;
  scheme_name: string;
  application_number: string;
  applied_date: string;
  status: string;
  requested_subsidy_inr: number;
  disbursed_amount_inr: number;
  pending_documents?: string;
  nodal_department?: string;
  official_portal?: string;
  notes?: string;
}

export interface AgriculturalService {
  service_id: string;
  title: string;
  category: string;
  description: string;
  provider: string;
  cost: string;
  how_to_access: string;
  contact_or_link: string;
}

// ─── Expert Consultation Types ──────────────────────────────────────────────

export interface AgriculturalExpert {
  expert_id: string;
  name: string;
  title: string;
  specialization: string;
  institution: string;
  crops_handled: string[];
  location_district: string;
  location_state: string;
  experience_years: number;
  languages_spoken: string[];
  consultation_methods: string[];
  fee_inr: number;
  available_days: string[];
  available_time_slots: string[];
  rating: number;
  total_consultations: number;
  bio: string;
  match_rationale?: string;
}

export interface ExpertAvailability {
  expert_id: string;
  expert_name: string;
  date: string;
  is_available_on_day: boolean;
  available_slots: string[];
  booked_slots: string[];
}

export interface ExpertConsultation {
  id: string;
  user_id: string;
  expert_id: string;
  expert_name: string;
  specialization: string;
  scheduled_date: string;
  time_slot: string;
  consultation_type: string;
  topic: string;
  crop_name?: string;
  problem_description?: string;
  status: string;
  cancellation_reason?: string;
  meeting_link_or_venue?: string;
  contact_number?: string;
  fee_inr: number;
}

