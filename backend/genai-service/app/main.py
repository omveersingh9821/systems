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
           Chat  RAG          Bounded Agents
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
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.api.routes import health, documents, rag, document_store, conversations, document_chunks, embeddings, pipeline, agents, workflows
from app.observability.config import get_observability_config
from app.observability.setup import configure_opentelemetry, instrument_clients, instrument_fastapi
from app.observability.context import new_request_id, reset_request_id
from app.observability import correlation, get_observability
from app.observability.logging import configure_structured_logging

log = structlog.get_logger()
settings = get_settings()
configure_structured_logging()
observability_config = get_observability_config(settings)
configure_opentelemetry(observability_config)
instrument_clients()


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    FastAPI lifespan — runs startup logic before serving, cleanup after.
    Errors during startup are logged as warnings (not crashes) so the
    service remains available even if Qdrant is temporarily unreachable.
    """
    from app.llm.config import get_llm_config
    llm_config = get_llm_config(settings)  # fail fast on invalid model infrastructure config
    log.info("genai_service.starting", port=settings.port, model=llm_config.model, provider=llm_config.provider)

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
    get_observability().flush()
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
instrument_fastapi(app)

from app.llm.exceptions import LLMAuthenticationError, LLMConfigurationError, LLMError, LLMInvalidRequestError, LLMTransientError

@app.exception_handler(LLMError)
async def llm_exception_handler(_request: Request, exc: LLMError):
    """Expose only normalized messages; provider details remain server-side."""
    log.error("llm.request_failed", error_type=type(exc).__name__)
    if isinstance(exc, LLMInvalidRequestError): status_code = 400
    elif isinstance(exc, (LLMAuthenticationError, LLMConfigurationError)): status_code = 500
    elif isinstance(exc, LLMTransientError): status_code = 503
    else: status_code = 502
    return JSONResponse(status_code=status_code, content={"detail": exc.public_message})

# ── Middleware ────────────────────────────────────────────────────────────────

@app.middleware("http")
async def request_correlation(request: Request, call_next):
    request_id, token = new_request_id(request.headers.get("X-Request-ID"))
    try:
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        trace_id = correlation().get("trace_id")
        if trace_id: response.headers["X-Trace-ID"] = trace_id
        return response
    finally:
        reset_request_id(token)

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
app.include_router(pipeline.router,       prefix="/api/v1/rag/pipeline",       tags=["rag-pipeline"])
app.include_router(agents.router,         prefix="/api/v1/agents",             tags=["agents"])
app.include_router(workflows.router,      prefix="/api/v1",                    tags=["workflows"])
