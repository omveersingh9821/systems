"""Authenticated embedding API contract tests using a fake provider service."""

from types import SimpleNamespace
from unittest.mock import AsyncMock

from app.embeddings.models import BatchEmbeddingResult, EmbeddingResult


def result(text_count=1):
    items = [EmbeddingResult(vector=[0.1, 0.2], dimensions=2, model="fake") for _ in range(text_count)]
    return BatchEmbeddingResult(embeddings=items, dimensions=2, model="fake")


def test_embedding_endpoint_requires_auth(client):
    assert client.post("/api/v1/embeddings", json={"text": "hello"}).status_code == 403


def test_single_embedding_endpoint(client, auth_headers):
    from app.api.routes.embeddings import get_embedding_service
    from app.main import app
    service = AsyncMock()
    service.embed_text.return_value = result().embeddings[0]
    app.dependency_overrides[get_embedding_service] = lambda: service
    try:
        response = client.post("/api/v1/embeddings", json={"text": "hello"}, headers=auth_headers)
    finally:
        app.dependency_overrides.pop(get_embedding_service, None)
    assert response.status_code == 200
    assert response.json()["dimensions"] == 2


def test_batch_embedding_endpoint(client, auth_headers):
    from app.api.routes.embeddings import get_embedding_service
    from app.main import app
    service = AsyncMock()
    service.embed_batch.return_value = result(2)
    app.dependency_overrides[get_embedding_service] = lambda: service
    try:
        response = client.post("/api/v1/embeddings/batch", json={"texts": ["a", "b"]}, headers=auth_headers)
    finally:
        app.dependency_overrides.pop(get_embedding_service, None)
    assert response.status_code == 200
    assert len(response.json()["embeddings"]) == 2


def test_document_embedding_checks_ownership(client, auth_headers):
    repository = AsyncMock()
    repository.get_owned_document.return_value = None
    from unittest.mock import patch
    with patch("app.api.routes.embeddings.ChunkRepository", return_value=repository):
        response = client.post("/api/v1/embeddings/documents/another-users-document", headers=auth_headers)
    assert response.status_code == 404
    repository.get_owned_document.assert_awaited_once_with("another-users-document", "test-user-001")
