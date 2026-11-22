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
  toolsExecuted?: ToolExecution[];
  createdAt: string;
}

export interface AssistantChatRequest {
  prompt: string;
  conversation_id?: string;
  farm_id?: string;
}

export interface AssistantChatData {
  conversation_id: string;
  reply: string;
  tools_executed: ToolExecution[];
  provider: string;
  created_at: string;
}

export interface AssistantChatResponse {
  success: boolean;
  data: AssistantChatData;
  message: string;
}

export interface ConversationHistoryResponse {
  success: boolean;
  conversation_id: string;
  messages: Array<{
    id: string;
    role: 'user' | 'assistant';
    content: string;
    tools_executed?: ToolExecution[];
    created_at: string;
  }>;
  total_messages: number;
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
}

export interface RAGQueryResponse {
  success: boolean;
  query: string;
  answer: string;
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
