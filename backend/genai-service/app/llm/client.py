"""
LLM Client — LiteLLM Gateway
=============================
Wraps LiteLLM so the service can call any provider (OpenAI, Anthropic, Gemini)
using a single unified interface.

Why LiteLLM?
------------
- One API for 100+ LLMs — just change llm_model in config, zero code changes
- OpenAI-compatible response format regardless of provider
- A clean extension point for retries, fallbacks, cost tracking, and callbacks

Retries, fallbacks, streaming, and budget enforcement are not configured here.

Model string examples
---------------------
  "gpt-4o-mini"                           → OpenAI
  "anthropic/claude-3-5-haiku-20241022"   → Anthropic
  "gemini/gemini-1.5-flash"               → Google Gemini

RAG system prompt
-----------------
The model is instructed to answer ONLY from the provided context chunks.
This prevents hallucinations — if the context is insufficient, the model
says so instead of fabricating an answer.

Architecture
------------
  Frontend
     ↓
  FastAPI /rag/query or /rag/chat
     ↓
  EmbeddingService → query vector
     ↓
  VectorRetriever  → top-k context chunks
     ↓
  LLMClient        → answer string
"""

import os
import litellm
import structlog
from app.core.config import get_settings

log = structlog.get_logger()
settings = get_settings()

# Set provider API keys on the litellm module (it reads them from here)
if settings.openai_api_key:
    os.environ["OPENAI_API_KEY"] = settings.openai_api_key
if settings.anthropic_api_key:
    os.environ["ANTHROPIC_API_KEY"] = settings.anthropic_api_key
if settings.google_api_key:
    os.environ["GOOGLE_API_KEY"] = settings.google_api_key

# ── System prompt ──────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """\
You are a helpful assistant with access to a knowledge base.

Answer questions using ONLY the context provided below.
If the context does not contain enough information, say:
"I don't have enough information in the knowledge base to answer that."

Do not fabricate information. Do not use knowledge outside the provided context.
When relevant, cite which document or section your answer comes from.

Context:
{context}
"""


def _build_context(chunks: list[dict]) -> str:
    """Format retrieved chunks into a readable context block."""
    parts = []
    for i, chunk in enumerate(chunks, 1):
        source = chunk.get("filename", "unknown")
        text = chunk.get("text", "")
        score = chunk.get("score", 0.0)
        parts.append(f"[{i}] Source: {source} (relevance: {score:.2f})\n{text}")
    return "\n\n---\n\n".join(parts)


# ── Client ─────────────────────────────────────────────────────────────────────

class LLMClient:
    """
    Unified LLM client via LiteLLM.

    Swap providers by changing llm_model in .env — no code changes needed.
    """

    def __init__(self):
        self.model = settings.llm_model
        self.temperature = settings.llm_temperature
        self.max_tokens = settings.llm_max_tokens

    def _completion_options(self) -> dict:
        """Credentials and endpoint options for an optional LiteLLM Proxy."""
        if not settings.litellm_api_base:
            return {}
        return {
            "api_base": settings.litellm_api_base.rstrip("/"),
            "api_key": settings.litellm_api_key,
        }

    async def generate(self, question: str, context_chunks: list[dict]) -> str:
        """
        Single-turn RAG generation.

        Parameters
        ----------
        question : str
            The user's question.
        context_chunks : list[dict]
            Retrieved chunks from the vector store.

        Returns
        -------
        str
            The model's answer grounded in the provided context.
        """
        context = _build_context(context_chunks)
        system = _SYSTEM_PROMPT.format(context=context)

        log.info("llm.generate", model=self.model, chunks=len(context_chunks))

        response = await litellm.acompletion(
            model=self.model,
            messages=[
                {"role": "system", "content": system},
                {"role": "user", "content": question},
            ],
            temperature=self.temperature,
            max_tokens=self.max_tokens,
            **self._completion_options(),
        )
        return response.choices[0].message.content or ""

    async def chat(
        self,
        messages: list[dict],
        context_chunks: list[dict],
    ) -> str:
        """
        Multi-turn chat with RAG context injected via system prompt.

        Parameters
        ----------
        messages : list[dict]
            Full conversation history — [{"role": "user"|"assistant", "content": "..."}]
        context_chunks : list[dict]
            Retrieved chunks for the latest user message.
        """
        context = _build_context(context_chunks)
        system = _SYSTEM_PROMPT.format(context=context)

        full_messages = [{"role": "system", "content": system}] + messages

        log.info("llm.chat", model=self.model, turns=len(messages), chunks=len(context_chunks))

        response = await litellm.acompletion(
            model=self.model,
            messages=full_messages,
            temperature=self.temperature,
            max_tokens=self.max_tokens,
            **self._completion_options(),
        )
        return response.choices[0].message.content or ""
