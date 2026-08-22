"""
Configuration
=============
Single source of truth for all runtime settings.
Uses pydantic-settings — reads from .env file and environment variables.

All fields have defaults so the service starts without a .env (useful for tests).
Override via .env for local dev or environment variables in production.
"""

from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # ── Server ────────────────────────────────────────────────────────────────
    port: int = 8000
    cors_origins: list[str] = ["http://localhost:5173"]
    log_level: str = "INFO"
    app_env: str = "development"
    app_version: str = "0.2.0"

    # ── AI observability ─────────────────────────────────────────────────────
    observability_enabled: bool = True
    observability_capture_content: bool = False
    langfuse_public_key: str = ""
    langfuse_secret_key: str = ""
    langfuse_base_url: str = "https://cloud.langfuse.com"
    langfuse_sample_rate: float = 1.0
    otel_service_name: str = "genai-service"

    # ── Auth ─────────────────────────────────────────────────────────────────
    # Must match jwtSecret in auth-service/config/config.development.json.
    # The genai-service verifies tokens locally — no auth-service call per request.
    jwt_secret: str = "n0ky64EWU2s6jhfdy2BB85ZSff/c94om8KSl6Ue9Ktk="
    jwt_algorithm: str = "HS256"

    # ── LLM Gateway (LiteLLM) ─────────────────────────────────────────────────
    llm_provider: str = "litellm"
    # LiteLLM model string — provider inferred from prefix:
    #   "gpt-4o-mini"                           → OpenAI
    #   "anthropic/claude-3-5-haiku-20241022"   → Anthropic
    #   "gemini/gemini-1.5-flash"               → Google Gemini
    llm_model: str = "gpt-4o-mini"
    llm_temperature: float = 0.1
    llm_max_tokens: int = 1024
    llm_timeout_seconds: float = 30.0
    llm_max_retries: int = 2
    llm_retry_base_seconds: float = 0.25
    llm_fallback_model: str = ""

    # Optional LiteLLM Proxy. When set, generation is routed through this
    # OpenAI-compatible endpoint instead of calling a provider directly.
    litellm_api_base: str = ""
    litellm_api_key: str = ""

    # Provider API keys — only the key for the active provider is needed
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    google_api_key: str = ""

    # ── Embeddings ────────────────────────────────────────────────────────────
    embedding_provider: str = "openai"
    embedding_model: str = "text-embedding-3-small"
    embedding_dimensions: int = 1536
    embedding_batch_size: int = 100
    embedding_max_inputs: int = 1000
    embedding_max_retries: int = 3
    embedding_retry_base_seconds: float = 0.25
    # Optional dedicated key used only when EMBEDDING_PROVIDER=openai.
    embedding_api_key: str = ""

    @property
    def openai_embedding_model(self) -> str:
        """Backward-compatible alias for existing retrieval code."""
        return self.embedding_model

    @property
    def openai_embedding_dimensions(self) -> int:
        return self.embedding_dimensions

    # ── Vector DB (Pinecone) ──────────────────────────────────────────────────
    # Pinecone is fully managed — no docker service required.
    # Create a free account at pinecone.io to get an API key.
    pinecone_api_key: str = ""
    vector_store_provider: str = "pinecone"
    vector_dimensions: int = 1536
    vector_metric: str = "cosine"
    vector_upsert_batch_size: int = 100
    pinecone_index: str = "documents"
    pinecone_cloud: str = "aws"
    pinecone_region: str = "us-east-1"
    pinecone_namespace: str = ""

    # ── Redis (caching) ───────────────────────────────────────────────────────
    redis_url: str = "redis://localhost:6379"
    s3_cache_ttl_seconds: int = 60

    # ── MongoDB (conversation history) ────────────────────────────────────────────
    mongodb_uri: str = "mongodb://localhost:27017"
    mongodb_database: str = "genai_service"

    # ── PostgreSQL (documents and chunks) ─────────────────────────────────────────────
    database_url: str = "postgresql+asyncpg://genai:genai@localhost:5432/genai"
    tokenizer_encoding: str = "cl100k_base"

    # ── Object storage (S3) ──────────────────────────────────────────────
    # Leave aws_endpoint_url empty in AWS. Point it at LocalStack for local dev.
    aws_region: str = "us-east-1"
    # Empty credentials use boto3's standard chain (IAM role, env, or profile).
    aws_access_key_id: str = ""
    aws_secret_access_key: str = ""
    aws_endpoint_url: str = ""
    s3_bucket_name: str = "system-design-genai-uploads"

    # ── Ingestion ─────────────────────────────────────────────────────────────
    chunk_size: int = 500
    chunk_overlap: int = 100
    retrieval_top_k: int = 5

    # ── Reranking / offline evaluation ───────────────────────────────────────
    reranker_enabled: bool = False
    reranker_provider: str = "local_cross_encoder"
    reranker_model: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"
    reranker_api_url: str = ""
    reranker_api_key: str = ""
    reranker_fallback_to_vector: bool = True
    retrieval_top_n: int = 20
    final_top_k: int = 5
    retrieval_strategy: str = "VECTOR_ONLY"
    fusion_strategy: str = "RRF"
    rrf_k: int = 60
    retrieval_allow_partial_failure: bool = True
    retrieval_provider_timeout_seconds: float = 8.0
    query_transformation_enabled: bool = True
    query_router_enabled: bool = True
    query_rewrite_enabled: bool = True
    multi_query_enabled: bool = True
    multi_query_max: int = 3
    hyde_enabled: bool = True
    decomposition_enabled: bool = True
    decomposition_max_sub_queries: int = 5
    transformation_timeout_ms: int = 5000
    transformation_history_max_messages: int = 6
    transformation_history_max_characters: int = 6000
    evaluation_judge_model: str = "gpt-4o-mini"
    evaluation_max_dataset_size: int = 100
    evaluation_concurrency: int = 2
    auth_service_url: str = "http://localhost:3003/api/v1"
    auth_permissions_url: str = "http://localhost:3003/api/v1/permissions/me"

    # ── Agentic AI ───────────────────────────────────────────────────────────
    agent_enabled: bool = True
    max_agent_iterations: int = 5
    max_agent_tool_calls: int = 10
    agent_timeout_seconds: float = 60.0
    agent_parallel_tools: bool = True
    agent_checkpoint_enabled: bool = True
    agent_context_max_messages: int = 12


@lru_cache
def get_settings() -> Settings:
    """Cached singleton — cheap after the first call."""
    return Settings()
