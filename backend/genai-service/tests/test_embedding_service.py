"""Embedding domain tests; no real provider calls."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.embeddings.config import EmbeddingConfig
from app.embeddings.exceptions import (
    EmbeddingDimensionError,
    EmbeddingInputError,
    EmbeddingRateLimitError,
    EmbeddingResponseError,
    EmbeddingTimeoutError,
)
from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult, EmbeddingUsage
from app.embeddings.service import EmbeddingService, build_embedding_provider


def config(**overrides) -> EmbeddingConfig:
    values = dict(
        provider="openai",
        model="test-model",
        dimensions=2,
        batch_size=2,
        max_inputs=10,
        max_retries=2,
        retry_base_seconds=0.01,
    )
    values.update(overrides)
    return EmbeddingConfig(**values)


def batch_for(texts: list[str], dimensions: int = 2, model: str = "test-model"):
    embeddings = [
        EmbeddingResult(
            vector=[float(index), float(index + 1)][:dimensions],
            dimensions=dimensions,
            model=model,
        )
        for index, _ in enumerate(texts)
    ]
    return BatchEmbeddingResult(
        embeddings=embeddings,
        dimensions=dimensions,
        model=model,
        usage=EmbeddingUsage(prompt_tokens=len(texts), total_tokens=len(texts)),
    )


class MockEmbeddingProvider:
    name = "mock"
    model = "test-model"
    dimensions = 2

    def __init__(self):
        self.embed_batch = AsyncMock(side_effect=lambda texts: batch_for(texts))

    async def embed_text(self, text):
        return (await self.embed_batch([text])).embeddings[0]


@pytest.mark.asyncio
async def test_single_embedding_is_normalized():
    service = EmbeddingService(MockEmbeddingProvider(), config())
    result = await service.embed_text("leave policy")
    assert result.model == "test-model"
    assert result.dimensions == 2
    assert len(result.vector) == 2


@pytest.mark.asyncio
async def test_batch_embedding_preserves_order_and_usage():
    service = EmbeddingService(MockEmbeddingProvider(), config())
    result = await service.embed_batch(["a", "b"])
    assert [item.vector for item in result.embeddings] == [[0.0, 1.0], [1.0, 2.0]]
    assert result.usage.total_tokens == 2


@pytest.mark.asyncio
async def test_empty_input_is_rejected_without_provider_call():
    provider = MockEmbeddingProvider()
    service = EmbeddingService(provider, config())
    with pytest.raises(EmbeddingInputError):
        await service.embed_text("  ")
    with pytest.raises(EmbeddingInputError):
        await service.embed_batch([])
    provider.embed_batch.assert_not_awaited()


@pytest.mark.asyncio
async def test_chunks_are_split_at_configured_batch_size():
    provider = MockEmbeddingProvider()
    service = EmbeddingService(provider, config(batch_size=2))
    result = await service.embed_batch(["a", "b", "c", "d", "e"])
    assert len(result.embeddings) == 5
    assert [call.args[0] for call in provider.embed_batch.await_args_list] == [
        ["a", "b"], ["c", "d"], ["e"]
    ]


@pytest.mark.asyncio
async def test_api_maximum_input_count_is_validated():
    service = EmbeddingService(MockEmbeddingProvider(), config(max_inputs=2))
    with pytest.raises(EmbeddingInputError, match="maximum of 2"):
        await service.embed_batch(["a", "b", "c"])


@pytest.mark.asyncio
async def test_non_retryable_provider_failure_is_not_retried():
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = EmbeddingResponseError("malformed")
    service = EmbeddingService(provider, config())
    with pytest.raises(EmbeddingResponseError):
        await service.embed_text("a")
    assert provider.embed_batch.await_count == 1


@pytest.mark.asyncio
@pytest.mark.parametrize("failure", [EmbeddingTimeoutError("timeout"), EmbeddingRateLimitError("rate")])
async def test_transient_failure_retries_then_succeeds(failure):
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = [failure, batch_for(["a"])]
    sleep = AsyncMock()
    service = EmbeddingService(provider, config(), sleep=sleep)
    result = await service.embed_text("a")
    assert result.dimensions == 2
    sleep.assert_awaited_once_with(0.01)


@pytest.mark.asyncio
async def test_retry_uses_exponential_backoff():
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = [
        EmbeddingTimeoutError("one"),
        EmbeddingTimeoutError("two"),
        batch_for(["a"]),
    ]
    sleep = AsyncMock()
    service = EmbeddingService(provider, config(), sleep=sleep)
    await service.embed_text("a")
    assert [call.args[0] for call in sleep.await_args_list] == [0.01, 0.02]


@pytest.mark.asyncio
async def test_retry_stops_at_maximum_count():
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = EmbeddingTimeoutError("timeout")
    service = EmbeddingService(provider, config(max_retries=2), sleep=AsyncMock())
    with pytest.raises(EmbeddingTimeoutError):
        await service.embed_text("a")
    assert provider.embed_batch.await_count == 3


@pytest.mark.asyncio
async def test_invalid_dimensions_are_rejected():
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = lambda texts: batch_for(texts, dimensions=1)
    service = EmbeddingService(provider, config())
    with pytest.raises(EmbeddingDimensionError, match="expected 2"):
        await service.embed_text("a")


@pytest.mark.asyncio
async def test_missing_provider_items_are_rejected():
    provider = MockEmbeddingProvider()
    provider.embed_batch.side_effect = None
    provider.embed_batch.return_value = BatchEmbeddingResult(
        embeddings=[], dimensions=2, model="test-model"
    )
    service = EmbeddingService(provider, config())
    with pytest.raises(EmbeddingResponseError, match="0 embeddings for 1"):
        await service.embed_text("a")


def test_provider_model_must_match_configuration():
    provider = MockEmbeddingProvider()
    provider.model = "wrong-model"
    with pytest.raises(EmbeddingResponseError, match="does not match"):
        EmbeddingService(provider, config())


def test_litellm_provider_uses_proxy_key_and_normalized_v1_url():
    settings = SimpleNamespace(
        litellm_api_key="proxy-key",
        litellm_api_base="https://proxy.example.com/",
        embedding_api_key="",
        openai_api_key="placeholder",
    )
    provider_config = config(provider="litellm")
    with patch("app.embeddings.service.OpenAIEmbeddingProvider") as provider_class:
        build_embedding_provider(provider_config, settings)
    provider_class.assert_called_once_with(
        api_key="proxy-key",
        model="test-model",
        dimensions=2,
        base_url="https://proxy.example.com/v1",
        name="litellm",
    )


def test_openai_provider_does_not_use_litellm_credentials():
    settings = SimpleNamespace(
        litellm_api_key="proxy-key",
        litellm_api_base="https://proxy.example.com",
        embedding_api_key="embedding-key",
        openai_api_key="openai-key",
    )
    with patch("app.embeddings.service.OpenAIEmbeddingProvider") as provider_class:
        build_embedding_provider(config(provider="openai"), settings)
    assert provider_class.call_args.kwargs["api_key"] == "embedding-key"
    assert provider_class.call_args.kwargs["base_url"] is None
