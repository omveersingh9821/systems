"""
Integration tests for RAG endpoints.

All external services (Qdrant, OpenAI, LiteLLM) are mocked.
Tests verify:
  - Auth enforcement (no token → 403)
  - Correct request/response shapes
  - The retrieve → generate pipeline is called correctly
"""

import pytest
from unittest.mock import AsyncMock, patch, MagicMock


MOCK_EMBEDDING = [0.1] * 1536

MOCK_CHUNKS = [
    {
        "document_id": "doc-001",
        "filename": "architecture.md",
        "text": "RAG stands for Retrieval-Augmented Generation.",
        "score": 0.95,
        "chunk_index": 0,
    }
]

MOCK_ANSWER = "RAG stands for Retrieval-Augmented Generation."


# ── /rag/query ────────────────────────────────────────────────────────────────

def test_rag_query_requires_auth(client):
    """No Authorization header → 403."""
    response = client.post("/api/v1/rag/query", json={"question": "what is RAG?"})
    assert response.status_code == 403


def test_rag_query_success(client, auth_headers):
    with (
        patch("app.api.routes.rag.EmbeddingService") as MockEmbed,
        patch("app.api.routes.rag.get_retriever") as MockRetriever,
        patch("app.api.routes.rag.LLMClient") as MockLLM,
    ):
        embed_instance = AsyncMock()
        embed_instance.embed_query = AsyncMock(return_value=MOCK_EMBEDDING)
        MockEmbed.return_value = embed_instance

        retriever_instance = AsyncMock()
        retriever_instance.retrieve = AsyncMock(return_value=MOCK_CHUNKS)
        MockRetriever.return_value = retriever_instance

        llm_instance = AsyncMock()
        llm_instance.generate = AsyncMock(return_value=MOCK_ANSWER)
        llm_instance.model = "gpt-4o-mini"
        MockLLM.return_value = llm_instance

        response = client.post(
            "/api/v1/rag/query",
            json={"question": "What is RAG?"},
            headers=auth_headers,
        )

    assert response.status_code == 200
    data = response.json()
    assert data["answer"] == MOCK_ANSWER
    assert len(data["sources"]) == 1
    assert data["sources"][0]["filename"] == "architecture.md"
    assert data["sources"][0]["score"] == 0.95
    assert data["model"] == "gpt-4o-mini"
    retriever_instance.retrieve.assert_awaited_once_with(
        MOCK_EMBEDDING,
        top_k=5,
        document_id=None,
        owner_id="test-user-001",
    )


def test_rag_query_returns_sources(client, auth_headers):
    """Verify source chunk fields are correctly mapped."""
    with (
        patch("app.api.routes.rag.EmbeddingService") as MockEmbed,
        patch("app.api.routes.rag.get_retriever") as MockRetriever,
        patch("app.api.routes.rag.LLMClient") as MockLLM,
    ):
        embed_instance = AsyncMock()
        embed_instance.embed_query = AsyncMock(return_value=MOCK_EMBEDDING)
        MockEmbed.return_value = embed_instance

        retriever_instance = AsyncMock()
        retriever_instance.retrieve = AsyncMock(return_value=MOCK_CHUNKS)
        MockRetriever.return_value = retriever_instance

        llm_instance = AsyncMock()
        llm_instance.generate = AsyncMock(return_value="answer")
        llm_instance.model = "gpt-4o-mini"
        MockLLM.return_value = llm_instance

        response = client.post(
            "/api/v1/rag/query",
            json={"question": "test", "top_k": 3},
            headers=auth_headers,
        )

    assert response.status_code == 200
    source = response.json()["sources"][0]
    assert source["document_id"] == "doc-001"
    assert source["filename"] == "architecture.md"
    assert "text" in source
    assert "score" in source


# ── /rag/chat ─────────────────────────────────────────────────────────────────

def test_rag_chat_requires_auth(client):
    response = client.post(
        "/api/v1/rag/chat",
        json={"messages": [{"role": "user", "content": "hello"}]},
    )
    assert response.status_code == 403


def test_rag_chat_success(client, auth_headers):
    with (
        patch("app.api.routes.rag.EmbeddingService") as MockEmbed,
        patch("app.api.routes.rag.get_retriever") as MockRetriever,
        patch("app.api.routes.rag.LLMClient") as MockLLM,
        patch("app.api.routes.rag.get_conversation_repository") as MockConversations,
    ):
        embed_instance = AsyncMock()
        embed_instance.embed_query = AsyncMock(return_value=MOCK_EMBEDDING)
        MockEmbed.return_value = embed_instance

        retriever_instance = AsyncMock()
        retriever_instance.retrieve = AsyncMock(return_value=MOCK_CHUNKS)
        MockRetriever.return_value = retriever_instance

        llm_instance = AsyncMock()
        llm_instance.chat = AsyncMock(return_value=MOCK_ANSWER)
        llm_instance.model = "gpt-4o-mini"
        MockLLM.return_value = llm_instance

        conversation_repository = AsyncMock()
        conversation_repository.append_exchange = AsyncMock(return_value="507f1f77bcf86cd799439011")
        MockConversations.return_value = conversation_repository

        response = client.post(
            "/api/v1/rag/chat",
            json={
                "messages": [
                    {"role": "user", "content": "What is RAG?"},
                    {"role": "assistant", "content": "RAG is..."},
                    {"role": "user", "content": "Can you expand on that?"},
                ]
            },
            headers=auth_headers,
        )

    assert response.status_code == 200
    data = response.json()
    assert data["answer"] == MOCK_ANSWER
    assert data["conversation_id"] == "507f1f77bcf86cd799439011"


def test_rag_chat_no_user_message(client, auth_headers):
    """Empty messages list → returns a fallback response, not an error."""
    with (
        patch("app.api.routes.rag.EmbeddingService"),
        patch("app.api.routes.rag.get_retriever"),
        patch("app.api.routes.rag.LLMClient"),
    ):
        response = client.post(
            "/api/v1/rag/chat",
            json={"messages": []},
            headers=auth_headers,
        )
    assert response.status_code == 200
    assert "No user message" in response.json()["answer"]
