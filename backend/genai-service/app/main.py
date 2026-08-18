"""
GenAI Service — Entry Point
============================
FastAPI application for the RAG-powered AI backend.

Architecture
------------
            React Frontend
                ↓
            FastAPI (this file)
                ↓
            ┌────┼──────────────┐
            ↓    ↓              ↓
           Chat  RAG          Agents (future)
            ↓    ↓
        LiteLLM 
        Gateway   Vector DB (Qdrant)
            ↓                  ↓
        OpenAI/Anthropic/  Embeddings (OpenAI)
            Gemini

Startup sequence (lifespan)
----------------------------
  1. Ensure Qdrant collection exists (creates it on first run)
  2. Log ready state
  3. (on shutdown) Log shutdown

CORS
----
Configured to accept requests from the React dev server (localhost:5173).
Add additional origins via CORS_ORIGINS in .env for staging/production.
"""

from contextlib import asynccontextmanager
import structlog
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.api.routes import health, documents, rag, document_store, conversations, document_chunks, embeddings

log = structlog.get_logger()
settings = get_settings()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI lifespan — runs startup logic before serving, cleanup after.
    Errors during startup are logged as warnings (not crashes) so the
    service remains available even if Qdrant is temporarily unreachable.
    """
    log.info("genai_service.starting", port=settings.port, model=settings.llm_model)

    try:
        from app.retrieval.retriever import get_retriever
        await get_retriever().ensure_index()
        log.info("genai_service.pinecone_ready", index=settings.pinecone_index)
    except Exception as exc:
        log.warning(
            "genai_service.pinecone_unavailable",
            error=str(exc),
            hint="Set PINECONE_API_KEY in .env",
        )

    try:
        from app.storage.s3 import get_s3_storage
        storage = get_s3_storage()
        await storage.ensure_bucket()
        log.info("genai_service.s3_ready", bucket=storage.bucket)
    except Exception as exc:
        log.warning(
            "genai_service.s3_unavailable",
            error=str(exc),
            hint="Start LocalStack or configure AWS credentials and S3_BUCKET_NAME",
        )

    try:
        from app.conversations.repository import get_conversation_repository
        await get_conversation_repository().ensure_indexes()
        log.info("genai_service.mongodb_ready", collection="conversations")
    except Exception as exc:
        log.warning("genai_service.mongodb_unavailable", error=str(exc))

    log.info("genai_service.ready")
    yield
    log.info("genai_service.shutdown")


app = FastAPI(
    title="GenAI Service",
    description=(
        "RAG-powered AI backend for the System Design platform.\n\n"
        "LLM providers: OpenAI, Anthropic, Gemini (via LiteLLM).\n"
        "Vector store: Pinecone (cloud-hosted)."
    ),
    version="0.1.0",
    lifespan=lifespan,
)

# ── Middleware ────────────────────────────────────────────────────────────────

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routes ────────────────────────────────────────────────────────────────────

app.include_router(health.router,         prefix="/api/v1",                    tags=["health"])
app.include_router(documents.router,      prefix="/api/v1/documents",          tags=["rag-documents"])
app.include_router(document_store.router, prefix="/api/v1/documents/store",    tags=["document-store"])
app.include_router(rag.router,            prefix="/api/v1/rag",                tags=["rag"])
app.include_router(conversations.router,  prefix="/api/v1/conversations",      tags=["conversations"])
app.include_router(document_chunks.router,prefix="/api/v1/documents",          tags=["document-chunks"])
app.include_router(embeddings.router,     prefix="/api/v1/embeddings",         tags=["internal-embeddings"])
