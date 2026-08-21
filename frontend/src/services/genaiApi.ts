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
  chunk_id: string;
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
  input_tokens?: number | null;
  output_tokens?: number | null;
  total_tokens?: number | null;
  latency?: number | null;
  estimated_cost?: number | null;
  retry_count?: number;
  fallback_used?: boolean;
  request_id?: string | null;
}

export type RAGStreamEvent =
  | { type: 'token'; content: string }
  | ({ type: 'complete' } & Omit<RAGResponse, 'answer'>)
  | { type: 'error'; message: string };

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
  character_count: number;
  overlap_start_offset: number | null;
  overlap_end_offset: number | null;
  overlap_character_count: number;
  page_number: number | null;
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
    chunking_strategy: string;
    total_characters: number;
    search_query?: string | null;
  };
}

export interface HealthResponse {
  status: 'ok' | 'degraded';
  service: string;
  checks: Record<string, string>;
}

export type PipelineStatus = 'PENDING'|'RUNNING'|'SUCCESS'|'FAILED';
export type PipelineView = 'USER_VIEW'|'DEBUG_VIEW'|'ADMIN_VIEW';
export interface PipelineStep { step_id:string;type:string;status:PipelineStatus;started_at?:string|null;completed_at?:string|null;duration_ms?:number|null;input_summary:Record<string,unknown>;output_summary:Record<string,unknown>;debug_data:Record<string,unknown>;error?:string|null }
export interface PipelineExecution { execution_id:string;trace_id?:string|null;request_id?:string|null;type:'INGESTION'|'QUERY';status:PipelineStatus;view_level:PipelineView;started_at:string;completed_at?:string|null;original_query?:string|null;final_answer?:string|null;document_id?:string|null;steps:PipelineStep[] }

// ── API functions ─────────────────────────────────────────────────────────────

export const genaiApi = {
  getIngestionPipeline: async(documentId:string,viewLevel:PipelineView='USER_VIEW'):Promise<PipelineExecution> => {
    const {data}=await axios.get<PipelineExecution>(`${BASE}/rag/pipeline/ingestion/${documentId}`,{params:{view_level:viewLevel}});return data;
  },
  runQueryPipeline: async(question:string,topK=5,documentId?:string,viewLevel:PipelineView='USER_VIEW'):Promise<PipelineExecution> => {
    const {data}=await axios.post<PipelineExecution>(`${BASE}/rag/pipeline/query`,{question,top_k:topK,view_level:viewLevel,...(documentId&&{document_id:documentId})});return data;
  },
  /** Single-turn RAG query */
  query: async (question: string, topK = 5, documentId?: string): Promise<RAGResponse> => {
    const { data } = await axios.post<RAGResponse>(`${BASE}/rag/query`, {
      question,
      top_k: topK,
      ...(documentId && { document_id: documentId }),
    });
    return data;
  },

  /** SSE over fetch is used because EventSource cannot POST a JSON body. */
  queryStream: async (
    question: string,
    onEvent: (event: RAGStreamEvent) => void,
    signal?: AbortSignal,
    topK = 5,
    documentId?: string,
  ): Promise<void> => {
    const token = localStorage.getItem('dropbox_jwt');
    const response = await fetch(`${BASE}/rag/query/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ question, top_k: topK, ...(documentId && { document_id: documentId }) }),
      signal,
    });
    if (response.status === 401 || response.status === 403) throw new Error('Your session is not authorized. Please sign in again.');
    if (!response.ok || !response.body) throw new Error('The AI service is unavailable.');
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    while (true) {
      const { done, value } = await reader.read();
      buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split('\n\n');
      buffer = frames.pop() ?? '';
      for (const frame of frames) {
        const data = frame.split('\n').find(line => line.startsWith('data: '));
        if (data) onEvent(JSON.parse(data.slice(6)) as RAGStreamEvent);
      }
      if (done) break;
    }
  },

  chatStream: async (
    messages: ChatMessage[],
    onEvent: (event: RAGStreamEvent) => void,
    signal?: AbortSignal,
    topK = 5,
    conversationId?: string,
  ): Promise<void> => {
    const token = localStorage.getItem('dropbox_jwt');
    const response = await fetch(`${BASE}/rag/chat/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({ messages, top_k: topK, ...(conversationId && { conversation_id: conversationId }) }), signal,
    });
    if (response.status === 401 || response.status === 403) throw new Error('Your session is not authorized. Please sign in again.');
    if (!response.ok || !response.body) throw new Error('The AI service is unavailable.');
    const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = '';
    while (true) {
      const { done, value } = await reader.read(); buffer += decoder.decode(value, { stream: !done });
      const frames = buffer.split('\n\n'); buffer = frames.pop() ?? '';
      for (const frame of frames) { const data = frame.split('\n').find(line => line.startsWith('data: ')); if (data) onEvent(JSON.parse(data.slice(6)) as RAGStreamEvent); }
      if (done) break;
    }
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

  getDocumentChunks: async (documentId: string, page = 1, pageSize = 20, filters?: {
    q?: string; min_tokens?: number; max_tokens?: number; min_characters?: number; max_characters?: number;
  }): Promise<DocumentChunkDetail> => {
    const [details, chunks] = await Promise.all([
      axios.get<Omit<DocumentChunkDetail, 'chunks'>>(`${BASE}/documents/${documentId}/details`),
      axios.get<DocumentChunkDetail['chunks']>(`${BASE}/documents/${documentId}/chunks`, { params: { page, page_size: pageSize, ...filters } }),
    ]);
    return { ...details.data, chunks: chunks.data };
  },

  getDocumentChunk: async (documentId: string, chunkId: string): Promise<DocumentChunk> => {
    const { data } = await axios.get<DocumentChunk>(`${BASE}/documents/${documentId}/chunks/${chunkId}`);
    return data;
  },

  getDocumentChunkByIndex: async (documentId: string, chunkIndex: number): Promise<DocumentChunk> => {
    const { data } = await axios.get<DocumentChunk>(`${BASE}/documents/${documentId}/chunks/index/${chunkIndex}`);
    return data;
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
