"""API tests for authenticated MongoDB conversation history."""

from datetime import datetime, timezone
from unittest.mock import AsyncMock, patch


def _conversation():
    now = datetime.now(timezone.utc)
    return {
        "conversation_id": "507f1f77bcf86cd799439011",
        "title": "What is RAG?",
        "message_count": 2,
        "messages": [
            {"role": "user", "content": "What is RAG?", "sources": [], "model": None, "created_at": now},
            {"role": "assistant", "content": "RAG retrieves context.", "sources": [], "model": "gpt-4o-mini", "created_at": now},
        ],
        "created_at": now,
        "updated_at": now,
    }


def test_list_conversations_requires_auth(client):
    assert client.get("/api/v1/conversations").status_code == 403


def test_list_conversations(client, auth_headers):
    repository = AsyncMock()
    repository.list_for_owner.return_value = [_conversation()]
    with patch("app.api.routes.conversations.get_conversation_repository", return_value=repository):
        response = client.get("/api/v1/conversations", headers=auth_headers)
    assert response.status_code == 200
    assert response.json()["total"] == 1
    assert response.json()["conversations"][0]["title"] == "What is RAG?"
    repository.list_for_owner.assert_awaited_once_with("test-user-001")


def test_get_conversation(client, auth_headers):
    repository = AsyncMock()
    repository.get.return_value = _conversation()
    with patch("app.api.routes.conversations.get_conversation_repository", return_value=repository):
        response = client.get(
            "/api/v1/conversations/507f1f77bcf86cd799439011",
            headers=auth_headers,
        )
    assert response.status_code == 200
    assert len(response.json()["messages"]) == 2
    repository.get.assert_awaited_once_with("507f1f77bcf86cd799439011", "test-user-001")


def test_delete_conversation(client, auth_headers):
    repository = AsyncMock()
    repository.delete.return_value = True
    with patch("app.api.routes.conversations.get_conversation_repository", return_value=repository):
        response = client.delete(
            "/api/v1/conversations/507f1f77bcf86cd799439011",
            headers=auth_headers,
        )
    assert response.status_code == 204
