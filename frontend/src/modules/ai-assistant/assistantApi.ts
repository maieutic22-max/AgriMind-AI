import { apiClient } from '../../services/api';
import {
  AssistantChatRequest,
  AssistantChatResponse,
  ConversationHistoryResponse,
  RAGQueryRequest,
  RAGQueryResponse,
  RAGStatusResponse,
} from './types';

export const assistantApi = {
  async sendMessage(
    prompt: string,
    conversationId?: string,
    farmId?: string
  ): Promise<AssistantChatResponse> {
    const payload: AssistantChatRequest = {
      prompt,
      conversation_id: conversationId,
      farm_id: farmId,
    };
    const response = await apiClient.post<AssistantChatResponse>('/assistant/chat', payload);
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

  async queryKnowledge(query: string, topK: number = 4): Promise<RAGQueryResponse> {
    const payload: RAGQueryRequest = { query, top_k: topK };
    const response = await apiClient.post<RAGQueryResponse>('/rag/query', payload);
    return response.data;
  },

  async ingest(forceReindex: boolean = false): Promise<any> {
    const response = await apiClient.post('/rag/ingest', { force_reindex: forceReindex });
    return response.data;
  },
};
