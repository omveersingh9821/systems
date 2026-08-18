"""Unit tests for LiteLLM direct-provider and proxy routing."""

from types import SimpleNamespace
from unittest.mock import AsyncMock, patch

import pytest

from app.llm.client import LLMClient


@pytest.mark.asyncio
async def test_generate_routes_through_configured_litellm_proxy():
    response = SimpleNamespace(
        choices=[SimpleNamespace(message=SimpleNamespace(content="Grounded answer"))]
    )

    with (
        patch("app.llm.client.settings.litellm_api_base", "https://proxy.example.com/"),
        patch("app.llm.client.settings.litellm_api_key", "test-virtual-key"),
        patch("app.llm.client.litellm.acompletion", new=AsyncMock(return_value=response)) as completion,
    ):
        answer = await LLMClient().generate(
            question="What is RAG?",
            context_chunks=[{"filename": "rag.md", "text": "RAG retrieves context.", "score": 0.9}],
        )

    assert answer == "Grounded answer"
    kwargs = completion.await_args.kwargs
    assert kwargs["api_base"] == "https://proxy.example.com"
    assert kwargs["api_key"] == "test-virtual-key"
    assert kwargs["model"] == "gpt-4o-mini"
    assert kwargs["messages"][0]["role"] == "system"
    assert "RAG retrieves context." in kwargs["messages"][0]["content"]
