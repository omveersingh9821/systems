/**
 * GenAI Service API client
 *
 * Communicates with the Python FastAPI genai-service (port 8000).
 * Auth: same JWT Bearer token used for all other services.
 * Axios default headers are set by AuthContext — no extra setup needed.
 */
import axios from 'axios';

const BASE = 'http://localhost:8000/api/v1';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface SourceChunk {
  document_id: string;
  filename: string;
  text: string;
  score: number;
  chunk_index: number;
}

export interface RAGResponse {
  answer: string;
  sources: SourceChunk[];
  model: string;
  conversation_id?: string | null;
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface StoredChatMessage {
  role: 'user' | 'assistant';
  content: string;
  sources: SourceChunk[];
  model: string | null;
  created_at: string;
}

export interface ConversationSummary {
  conversation_id: string;
  title: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends ConversationSummary {
  messages: StoredChatMessage[];
}

export interface ConversationListResponse {
  conversations: ConversationSummary[];
  total: number;
}

export interface IngestResponse {
  document_id: string;
  filename: string;
  chunks_created: number;
  status: string;
  object_key: string;
  embeddings_created: number;
  embedding_model: string;
  embedding_dimensions: number;
  vectors_stored: number;
}

export interface StoredDocument {
  document_id: string;
  filename: string;
  object_key: string;
  file_size: number;
  last_modified: string | null;
}

export interface DocumentListResponse {
  documents: StoredDocument[];
  total: number;
}

export interface DocumentChunk {
  chunk_id: string;
  chunk_index: number;
  text: string;
  token_count: number;
  start_offset: number;
  end_offset: number;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface DocumentChunkDetail {
  document_id: string;
  filename: string;
  content_type: string;
  file_size: number;
  status: 'UPLOADING' | 'PROCESSING' | 'PROCESSED' | 'FAILED';
  processing_error: string | null;
  embedding_status: 'PENDING' | 'EMBEDDING' | 'READY' | 'FAILED';
  embedding_model: string | null;
  embedding_dimensions: number | null;
  embedding_error: string | null;
  vector_status: 'PENDING' | 'STORING' | 'READY' | 'FAILED';
  vector_index: string | null;
  vector_error: string | null;
  created_at: string;
  chunks: {
    items: DocumentChunk[];
    page: number;
    page_size: number;
    total: number;
    average_tokens: number;
    chunk_size: number;
    chunk_overlap: number;
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  checks: Record<string, string>;
}

// ── API functions ─────────────────────────────────────────────────────────────

export const genaiApi = {
  /** Single-turn RAG query */
  query: async (question: string, topK = 5, documentId?: string): Promise<RAGResponse> => {
    const { data } = await axios.post<RAGResponse>(`${BASE}/rag/query`, {
      question,
      top_k: topK,
      ...(documentId && { document_id: documentId }),
    });
    return data;
  },

  /** Multi-turn RAG chat */
  chat: async (messages: ChatMessage[], topK = 5, conversationId?: string): Promise<RAGResponse> => {
    const { data } = await axios.post<RAGResponse>(`${BASE}/rag/chat`, {
      messages,
      top_k: topK,
      ...(conversationId && { conversation_id: conversationId }),
    });
    return data;
  },

  listConversations: async (): Promise<ConversationListResponse> => {
    const { data } = await axios.get<ConversationListResponse>(`${BASE}/conversations`);
    return data;
  },

  getConversation: async (conversationId: string): Promise<ConversationDetail> => {
    const { data } = await axios.get<ConversationDetail>(`${BASE}/conversations/${conversationId}`);
    return data;
  },

  deleteConversation: async (conversationId: string): Promise<void> => {
    await axios.delete(`${BASE}/conversations/${conversationId}`);
  },

  /** Upload and ingest a document */
  ingestDocument: async (file: File): Promise<IngestResponse> => {
    const form = new FormData();
    form.append('file', file);
    const { data } = await axios.post<IngestResponse>(`${BASE}/documents`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return data;
  },

  /** List the authenticated user's original documents persisted in S3. */
  listDocuments: async (): Promise<DocumentListResponse> => {
    const { data } = await axios.get<DocumentListResponse>(`${BASE}/documents`);
    return data;
  },

  getDocumentChunks: async (documentId: string, page = 1, pageSize = 20): Promise<DocumentChunkDetail> => {
    const [details, chunks] = await Promise.all([
      axios.get<Omit<DocumentChunkDetail, 'chunks'>>(`${BASE}/documents/${documentId}/details`),
      axios.get<DocumentChunkDetail['chunks']>(`${BASE}/documents/${documentId}/chunks`, { params: { page, page_size: pageSize } }),
    ]);
    return { ...details.data, chunks: chunks.data };
  },

  /** Delete an owned source document and its relational chunks. */
  deleteDocument: async (documentId: string): Promise<void> => {
    await axios.delete(`${BASE}/documents/${documentId}`);
  },

  /** Check genai-service health */
  health: async (): Promise<HealthResponse> => {
    const { data } = await axios.get<HealthResponse>(`${BASE}/health`);
    return data;
  },
};
