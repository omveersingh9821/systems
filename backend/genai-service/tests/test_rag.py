"""RAG API integration tests; all infrastructure is mocked."""
from unittest.mock import AsyncMock, patch
from app.llm.schemas import TokenUsage
from app.rag.schemas import RAGResult, SourceChunk

RESULT = RAGResult(answer="RAG retrieves context.", model="gpt-4o-mini",
    sources=[SourceChunk(document_id="d1", filename="rag.md", text="context", score=.9)],
    usage=TokenUsage(input_tokens=10, output_tokens=4, total_tokens=14), latency=.1)

def test_rag_query_requires_auth(client):
    assert client.post("/api/v1/rag/query", json={"question": "RAG?"}).status_code == 403

def test_rag_query_preserves_sources_and_metadata(client, auth_headers):
    service = AsyncMock(); service.query.return_value = RESULT
    with patch("app.api.routes.rag.RAGService", return_value=service):
        response = client.post("/api/v1/rag/query", json={"question": "RAG?"}, headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["sources"][0]["filename"] == "rag.md"
    assert response.json()["total_tokens"] == 14
    service.query.assert_awaited_once_with("RAG?", top_k=5, document_id=None, owner_id="test-user-001")

def test_rag_chat_persists_exchange(client, auth_headers):
    service = AsyncMock(); service.chat.return_value = RESULT
    repository = AsyncMock(); repository.append_exchange.return_value = "conversation-1"
    with patch("app.api.routes.rag.RAGService", return_value=service), patch("app.api.routes.rag.get_conversation_repository", return_value=repository):
        response = client.post("/api/v1/rag/chat", json={"messages":[{"role":"user","content":"RAG?"}]}, headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["conversation_id"] == "conversation-1"

def test_rag_stream_requires_auth(client):
    assert client.post("/api/v1/rag/query/stream", json={"question":"RAG?"}).status_code == 403
