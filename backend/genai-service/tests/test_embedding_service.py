"""Unit tests for embedding provider routing."""

from unittest.mock import patch

from app.embeddings.service import EmbeddingService


def test_embeddings_use_litellm_proxy_when_configured():
    with (
        patch("app.embeddings.service.settings.embedding_api_key", ""),
        patch("app.embeddings.service.settings.litellm_api_base", "https://proxy.example.com/"),
        patch("app.embeddings.service.settings.litellm_api_key", "virtual-key"),
        patch("app.embeddings.service.AsyncOpenAI") as client_class,
    ):
        service = EmbeddingService()

    client_class.assert_called_once_with(
        api_key="virtual-key",
        base_url="https://proxy.example.com",
    )
    assert service.backend == "litellm-proxy"


def test_embeddings_use_openai_without_proxy():
    with (
        patch("app.embeddings.service.settings.embedding_api_key", ""),
        patch("app.embeddings.service.settings.litellm_api_base", ""),
        patch("app.embeddings.service.settings.openai_api_key", "openai-key"),
        patch("app.embeddings.service.AsyncOpenAI") as client_class,
    ):
        service = EmbeddingService()

    client_class.assert_called_once_with(api_key="openai-key")
    assert service.backend == "openai"


def test_dedicated_embedding_key_takes_priority_over_proxy():
    with (
        patch("app.embeddings.service.settings.embedding_api_key", "embedding-key"),
        patch("app.embeddings.service.settings.litellm_api_base", "https://proxy.example.com"),
        patch("app.embeddings.service.settings.litellm_api_key", "virtual-key"),
        patch("app.embeddings.service.AsyncOpenAI") as client_class,
    ):
        service = EmbeddingService()

    client_class.assert_called_once_with(api_key="embedding-key")
    assert service.backend == "openai-dedicated"
