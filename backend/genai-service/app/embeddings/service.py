"""Provider-neutral embedding orchestration, validation, batching, and retry."""

from __future__ import annotations

import asyncio
import time
from collections.abc import Awaitable, Callable, Sequence
from typing import Protocol

import structlog

from app.core.config import Settings, get_settings
from app.embeddings.config import EmbeddingConfig, get_embedding_config
from app.embeddings.exceptions import (
    EmbeddingConfigurationError,
    EmbeddingDimensionError,
    EmbeddingError,
    EmbeddingInputError,
    EmbeddingResponseError,
    RetryableEmbeddingError,
)
from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult, EmbeddingUsage
from app.embeddings.providers import EmbeddingProvider, OpenAIEmbeddingProvider
from app.observability import get_observability

log = structlog.get_logger()


class EmbeddableChunk(Protocol):
    text: str


def build_embedding_provider(
    config: EmbeddingConfig | None = None,
    settings: Settings | None = None,
) -> EmbeddingProvider:
    runtime_settings = settings or get_settings()
    embedding_config = config or get_embedding_config(runtime_settings)
    if embedding_config.provider == "litellm":
        api_key = runtime_settings.litellm_api_key
        base_url = runtime_settings.litellm_api_base.rstrip("/")
        if not base_url:
            raise EmbeddingConfigurationError(
                "LITELLM_API_BASE is required for the LiteLLM embedding provider."
            )
        if not base_url.endswith("/v1"):
            base_url += "/v1"
    else:
        api_key = runtime_settings.embedding_api_key or runtime_settings.openai_api_key
        base_url = None
    if not api_key:
        raise EmbeddingConfigurationError(
            "An API key is required for the configured embedding provider."
        )
    # Provider selection lives here; application services never import an SDK.
    return OpenAIEmbeddingProvider(
        api_key=api_key,
        model=embedding_config.model,
        dimensions=embedding_config.dimensions,
        base_url=base_url,
        name=embedding_config.provider,
    )


class EmbeddingService:
    def __init__(
        self,
        provider: EmbeddingProvider | None = None,
        config: EmbeddingConfig | None = None,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self.config = config or get_embedding_config()
        self._provider = provider or build_embedding_provider(self.config)
        self._sleep = sleep
        if self._provider.model != self.config.model:
            raise EmbeddingResponseError(
                f"Configured model '{self.config.model}' does not match provider model "
                f"'{self._provider.model}'."
            )
        if self._provider.dimensions != self.config.dimensions:
            raise EmbeddingDimensionError(
                f"Configured dimensions {self.config.dimensions} do not match provider "
                f"dimensions {self._provider.dimensions}."
            )
        self.backend = self._provider.name
        self.model = self.config.model
        self.dimensions = self.config.dimensions

    def _validate_text(self, text: str) -> str:
        if not isinstance(text, str) or not text.strip():
            raise EmbeddingInputError("Embedding text must not be empty.")
        return text

    def _validate_result(self, result: BatchEmbeddingResult, expected: int) -> None:
        if len(result.embeddings) != expected:
            raise EmbeddingResponseError(
                f"Provider returned {len(result.embeddings)} embeddings for {expected} inputs."
            )
        if result.model != self.model:
            raise EmbeddingResponseError(
                f"Provider returned model '{result.model}', expected '{self.model}'."
            )
        for embedding in result.embeddings:
            actual = len(embedding.vector)
            if embedding.dimensions != actual or actual != self.dimensions:
                raise EmbeddingDimensionError(
                    f"Embedding dimensions mismatch: expected {self.dimensions}, got {actual}."
                )
            if embedding.model != self.model:
                raise EmbeddingResponseError(
                    f"Embedding model mismatch: expected '{self.model}', got '{embedding.model}'."
                )

    async def _call_with_retry(self, texts: list[str], batch_index: int) -> BatchEmbeddingResult:
        for attempt in range(self.config.max_retries + 1):
            started = time.perf_counter()
            try:
                result = await self._provider.embed_batch(texts)
                self._validate_result(result, len(texts))
                log.info(
                    "embeddings.batch_completed",
                    provider=self.backend,
                    model=self.model,
                    batch_index=batch_index,
                    batch_size=len(texts),
                    duration=time.perf_counter() - started,
                    retry_count=attempt,
                    usage_tokens=result.usage.total_tokens if result.usage else None,
                    status="success",
                )
                return result
            except RetryableEmbeddingError as exc:
                if attempt >= self.config.max_retries:
                    log.error(
                        "embeddings.batch_failed",
                        provider=self.backend,
                        model=self.model,
                        batch_index=batch_index,
                        batch_size=len(texts),
                        duration=time.perf_counter() - started,
                        retry_count=attempt,
                        error=type(exc).__name__,
                        status="failed",
                    )
                    raise
                delay = self.config.retry_base_seconds * (2**attempt)
                log.warning(
                    "embeddings.batch_retry",
                    provider=self.backend,
                    model=self.model,
                    batch_index=batch_index,
                    retry_count=attempt + 1,
                    delay_seconds=delay,
                    error=type(exc).__name__,
                )
                await self._sleep(delay)
            except EmbeddingError as exc:
                log.error(
                    "embeddings.batch_failed",
                    provider=self.backend,
                    model=self.model,
                    batch_index=batch_index,
                    batch_size=len(texts),
                    duration=time.perf_counter() - started,
                    retry_count=attempt,
                    error=type(exc).__name__,
                    status="failed",
                )
                raise

        raise AssertionError("unreachable")

    async def embed_text(self, text: str) -> EmbeddingResult:
        result = await self.embed_batch([text])
        return result.embeddings[0]

    async def embed_batch(self, texts: Sequence[str]) -> BatchEmbeddingResult:
        obs = get_observability()
        started = time.perf_counter()
        with obs.span(
            "embedding.generate",
            kind="embedding",
            model=self.model,
            attributes={
                "gen_ai.operation.name": "embeddings",
                "gen_ai.provider.name": self.backend,
                "gen_ai.request.model": self.model,
                "embedding.dimensions": self.dimensions,
                "embedding.batch_size": len(texts),
            },
            content={"input": list(texts)} if obs.config.capture_content else None,
        ) as span:
            try:
                result = await self._embed_batch_impl(texts)
                span.set(**{
                    "gen_ai.usage.input_tokens": result.usage.total_tokens if result.usage else None,
                })
                return result
            finally:
                obs.observe("embedding_latency", time.perf_counter() - started,
                            provider=self.backend, model=self.model)

    async def _embed_batch_impl(self, texts: Sequence[str]) -> BatchEmbeddingResult:
        if not texts:
            raise EmbeddingInputError("At least one text is required.")
        if len(texts) > self.config.max_inputs:
            raise EmbeddingInputError(
                f"A maximum of {self.config.max_inputs} texts is allowed."
            )
        validated = [self._validate_text(text) for text in texts]
        embeddings: list[EmbeddingResult] = []
        total_usage = EmbeddingUsage()
        has_usage = False

        for batch_index, start in enumerate(
            range(0, len(validated), self.config.batch_size)
        ):
            batch = validated[start : start + self.config.batch_size]
            result = await self._call_with_retry(batch, batch_index)
            embeddings.extend(result.embeddings)
            if result.usage:
                total_usage = total_usage + result.usage
                has_usage = True

        return BatchEmbeddingResult(
            embeddings=embeddings,
            dimensions=self.dimensions,
            model=self.model,
            usage=total_usage if has_usage else None,
        )

    async def embed_chunks(
        self, chunks: Sequence[EmbeddableChunk]
    ) -> BatchEmbeddingResult:
        return await self.embed_batch([chunk.text for chunk in chunks])

    # Compatibility methods for pre-existing query/RAG callers.
    async def embed_texts(self, texts: Sequence[str]) -> list[list[float]]:
        if not texts:
            return []
        result = await self.embed_batch(texts)
        return [embedding.vector for embedding in result.embeddings]

    async def embed_query(self, query: str) -> list[float]:
        return (await self.embed_text(query)).vector
