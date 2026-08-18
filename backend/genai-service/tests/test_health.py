"""
Tests for GET /api/v1/health
"""
from unittest.mock import AsyncMock, patch, MagicMock


def test_health_returns_200(client):
    with (
        patch("app.api.routes.health.aioredis.from_url") as mock_redis_factory,
        patch("app.api.routes.health.get_retriever") as mock_get_retriever,
    ):
        # Mock Redis ping
        redis_mock = AsyncMock()
        redis_mock.ping = AsyncMock()
        redis_mock.aclose = AsyncMock()
        mock_redis_factory.return_value = redis_mock

        # Mock Qdrant ping
        retriever_mock = AsyncMock()
        retriever_mock.ping = AsyncMock(return_value=True)
        mock_get_retriever.return_value = retriever_mock

        response = client.get("/api/v1/health")

    assert response.status_code == 200
    data = response.json()
    assert data["service"] == "genai-service"
    assert "status" in data
    assert "checks" in data


def test_health_degraded_when_redis_down(client):
    with (
        patch("app.api.routes.health.aioredis.from_url") as mock_redis_factory,
        patch("app.api.routes.health.get_retriever") as mock_get_retriever,
    ):
        # Redis raises an exception
        redis_mock = AsyncMock()
        redis_mock.ping = AsyncMock(side_effect=ConnectionError("refused"))
        mock_redis_factory.return_value = redis_mock

        retriever_mock = AsyncMock()
        retriever_mock.ping = AsyncMock(return_value=True)
        mock_get_retriever.return_value = retriever_mock

        response = client.get("/api/v1/health")

    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "degraded"
    assert data["checks"]["redis"] == "unavailable"
    assert data["checks"]["pinecone"] == "ok"
