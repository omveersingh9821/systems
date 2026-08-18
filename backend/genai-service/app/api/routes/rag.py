"""
RAG Route
=========
Retrieval-Augmented Generation endpoints.

Endpoints
---------
  POST /api/v1/rag/query   — single-turn question → answer
  POST /api/v1/rag/chat    — multi-turn conversation with RAG context

Auth
----
All endpoints require a valid JWT.

RAG Flow (per request)
----------------------
  1. Embed the user's question → query vector
  2. Search Qdrant for top-k semantically similar chunks
  3. Build a system prompt that includes the retrieved chunks as context
  4. Call the LLM (via LiteLLM gateway) with the context-augmented prompt
  5. Return the answer + source chunks

Why include sources in the response?
-------------------------------------
Showing source chunks in the UI lets users verify the answer.
This is critical for trust in production RAG systems —
users can see exactly which document(s) the answer came from.

Provider selection
------------------
The LLM provider is set via llm_model in config (e.g. "gpt-4o-mini",
"anthropic/claude-3-5-haiku-20241022", "gemini/gemini-1.5-flash").
No code changes needed to switch providers.
"""

from typing import Optional
from fastapi import APIRouter, Depends
from pydantic import BaseModel

from app.api.deps import get_current_user, CurrentUser
from app.embeddings.service import EmbeddingService
from app.retrieval.retriever import get_retriever
from app.llm.client import LLMClient
from app.core.config import get_settings
from app.conversations.repository import get_conversation_repository

router = APIRouter()
settings = get_settings()


# ── Request / Response models ─────────────────────────────────────────────────

class RAGQuery(BaseModel):
    question: str
    top_k: int = 5
    document_id: Optional[str] = None   # scope retrieval to one document


class ChatMessage(BaseModel):
    role: str      # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage]
    top_k: int = 5
    document_id: Optional[str] = None
    conversation_id: Optional[str] = None


class SourceChunk(BaseModel):
    document_id: str
    filename: str
    text: str
    score: float
    chunk_index: int = 0


class RAGResponse(BaseModel):
    answer: str
    sources: list[SourceChunk]
    model: str
    conversation_id: Optional[str] = None


# ── Helpers ───────────────────────────────────────────────────────────────────

def _chunks_to_sources(chunks: list[dict]) -> list[SourceChunk]:
    return [
        SourceChunk(
            document_id=c.get("document_id", ""),
            filename=c.get("filename", "unknown"),
            text=c.get("text", ""),
            score=c.get("score", 0.0),
            chunk_index=c.get("chunk_index", 0),
        )
        for c in chunks
    ]


# ── Routes ────────────────────────────────────────────────────────────────────

@router.post("/query", response_model=RAGResponse)
async def rag_query(
    body: RAGQuery,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Single-turn RAG query.

    Best for one-off questions where no conversation history is needed.
    Faster and simpler than /chat — use this for search-style interactions.
    """
    embedding_service = EmbeddingService()
    query_embedding = await embedding_service.embed_query(body.question)

    chunks = await get_retriever().retrieve(
        query_embedding,
        top_k=body.top_k,
        document_id=body.document_id,
        owner_id=user.userId,
    )

    llm = LLMClient()
    answer = await llm.generate(question=body.question, context_chunks=chunks)

    return RAGResponse(
        answer=answer,
        sources=_chunks_to_sources(chunks),
        model=llm.model,
    )


@router.post("/chat", response_model=RAGResponse)
async def rag_chat(
    body: ChatRequest,
    user: CurrentUser = Depends(get_current_user),
):
    """
    Multi-turn chat with RAG context.

    Retrieval is based on the LAST user message — earlier turns set context
    for the model but don't affect what chunks are retrieved.

    The full message history is passed to the LLM so it can give coherent
    follow-up answers (e.g. "Can you expand on that?" works correctly).
    """
    last_user_message = next(
        (m.content for m in reversed(body.messages) if m.role == "user"),
        None,
    )
    if not last_user_message:
        return RAGResponse(answer="No user message found.", sources=[], model="")

    embedding_service = EmbeddingService()
    query_embedding = await embedding_service.embed_query(last_user_message)

    chunks = await get_retriever().retrieve(
        query_embedding,
        top_k=body.top_k,
        document_id=body.document_id,
        owner_id=user.userId,
    )

    llm = LLMClient()
    answer = await llm.chat(
        messages=[{"role": m.role, "content": m.content} for m in body.messages],
        context_chunks=chunks,
    )

    conversation_id = await get_conversation_repository().append_exchange(
        owner_id=user.userId,
        user_content=last_user_message,
        assistant_content=answer,
        sources=[source.model_dump() for source in _chunks_to_sources(chunks)],
        model=llm.model,
        conversation_id=body.conversation_id,
    )

    return RAGResponse(
        answer=answer,
        sources=_chunks_to_sources(chunks),
        model=llm.model,
        conversation_id=conversation_id,
    )
