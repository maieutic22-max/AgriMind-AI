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

// ─── Government Schemes & Services API ───────────────────────────────────────
export const schemesApi = {
  async searchSchemes(params?: { category?: string; search?: string; state?: string; crop?: string }): Promise<any[]> {
    const response = await apiClient.get<any[]>('/schemes', { params });
    return response.data;
  },

  async getScheme(schemeId: string): Promise<any> {
    const response = await apiClient.get<any>(`/schemes/${schemeId}`);
    return response.data;
  },

  async checkSchemeEligibility(schemeId: string, landHoldingAcres?: number, state?: string, crops?: string[]): Promise<any> {
    const response = await apiClient.post<any>('/schemes/eligibility', {
      scheme_id: schemeId,
      land_holding_acres: landHoldingAcres,
      state,
      crops,
    });
    return response.data;
  },

  async getSchemeGuidance(schemeId: string): Promise<any> {
    const response = await apiClient.get<any>(`/schemes/${schemeId}/guidance`);
    return response.data;
  },

  async getFarmerApplications(status?: string): Promise<any[]> {
    const response = await apiClient.get<any[]>('/schemes/applications', { params: { status } });
    return response.data;
  },

  async searchServices(params?: { category?: string; search?: string }): Promise<any[]> {
    const response = await apiClient.get<any[]>('/schemes/services', { params });
    return response.data;
  },
};

// ─── Expert Consultation API ────────────────────────────────────────────────
export const expertApi = {
  async searchExperts(params?: { specialization?: string; crop?: string; language?: string; search?: string }): Promise<any[]> {
    const response = await apiClient.get<any[]>('/experts', { params });
    return response.data;
  },

  async getExpert(expertId: string): Promise<any> {
    const response = await apiClient.get<any>(`/experts/${expertId}`);
    return response.data;
  },

  async getExpertAvailability(expertId: string, date: string): Promise<any> {
    const response = await apiClient.get<any>(`/experts/${expertId}/availability`, { params: { date } });
    return response.data;
  },

  async recommendExperts(payload: { crop?: string; problemDescription?: string; symptomKeywords?: string[] }): Promise<any[]> {
    const response = await apiClient.post<any[]>('/experts/recommend', {
      crop: payload.crop,
      problem_description: payload.problemDescription,
      symptom_keywords: payload.symptomKeywords,
    });
    return response.data;
  },

  async getFarmerConsultations(status?: string): Promise<any[]> {
    const response = await apiClient.get<any[]>('/experts/consultations', { params: { status } });
    return response.data;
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
    const response = await apiClient.post<any>('/experts/consultations', payload);
    return response.data;
  },

  async cancelConsultation(consultationId: string, reason?: string): Promise<any> {
    const response = await apiClient.post<any>(`/experts/consultations/${consultationId}/cancel`, { reason });
    return response.data;
  },
};

// Also attach schemes and experts to assistantApi for unified convenience
Object.assign(assistantApi, schemesApi, expertApi);

