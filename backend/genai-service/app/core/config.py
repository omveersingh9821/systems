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

    # ── Auth ─────────────────────────────────────────────────────────────────
    # Must match jwtSecret in auth-service/config/config.development.json.
    # The genai-service verifies tokens locally — no auth-service call per request.
    jwt_secret: str = "n0ky64EWU2s6jhfdy2BB85ZSff/c94om8KSl6Ue9Ktk="
    jwt_algorithm: str = "HS256"

    # ── LLM Gateway (LiteLLM) ─────────────────────────────────────────────────
    # LiteLLM model string — provider inferred from prefix:
    #   "gpt-4o-mini"                           → OpenAI
    #   "anthropic/claude-3-5-haiku-20241022"   → Anthropic
    #   "gemini/gemini-1.5-flash"               → Google Gemini
    llm_model: str = "gpt-4o-mini"
    llm_temperature: float = 0.1
    llm_max_tokens: int = 1024

    # Optional LiteLLM Proxy. When set, generation is routed through this
    # OpenAI-compatible endpoint instead of calling a provider directly.
    litellm_api_base: str = ""
    litellm_api_key: str = ""

    # Provider API keys — only the key for the active provider is needed
    openai_api_key: str = ""
    anthropic_api_key: str = ""
    google_api_key: str = ""

    # ── Embeddings (OpenAI) ───────────────────────────────────────────────────
    openai_embedding_model: str = "text-embedding-3-small"
    openai_embedding_dimensions: int = 1536
    # Optional dedicated key for direct OpenAI embeddings. This takes priority
    # over LiteLLM Proxy routing and keeps chat and embedding credentials separate.
    embedding_api_key: str = ""

    # ── Vector DB (Pinecone) ──────────────────────────────────────────────────
    # Pinecone is fully managed — no docker service required.
    # Create a free account at pinecone.io to get an API key.
    pinecone_api_key: str = ""
    pinecone_index: str = "documents"
    pinecone_cloud: str = "aws"
    pinecone_region: str = "us-east-1"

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


@lru_cache
def get_settings() -> Settings:
    """Cached singleton — cheap after the first call."""
    return Settings()
