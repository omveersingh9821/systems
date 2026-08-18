"""
Test configuration and shared fixtures.

Strategy
--------
- Unit tests (test_ingestion.py): pure Python, no mocking
- Integration tests (test_health.py, test_rag.py): mock all external services
  so tests run without a Pinecone account, Redis, or OpenAI credentials

JWT fixture
-----------
Generates a valid test token using the same secret as the app.
"""

import pytest
import jwt
from fastapi.testclient import TestClient
from unittest.mock import AsyncMock, MagicMock, patch


@pytest.fixture(scope="session")
def auth_token() -> str:
    from app.core.config import get_settings
    s = get_settings()
    payload = {
        "userId": "test-user-001",
        "email": "test@example.com",
        "name": "Test User",
        "picture": "",
    }
    return jwt.encode(payload, s.jwt_secret, algorithm=s.jwt_algorithm)


@pytest.fixture(scope="session")
def auth_headers(auth_token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {auth_token}"}


@pytest.fixture
def client():
    """
    FastAPI TestClient with Pinecone mocked out.
    Prevents real Pinecone calls during lifespan startup and tests.
    """
    mock_pc = MagicMock()
    mock_pc.list_indexes.return_value = MagicMock(
        __iter__=lambda self: iter([])
    )
    mock_pc.create_index = MagicMock()
    mock_index = MagicMock()
    mock_index.upsert = MagicMock()
    mock_index.query = MagicMock(return_value=MagicMock(matches=[]))
    mock_index.delete = MagicMock()
    mock_pc.Index.return_value = mock_index

    with (
        patch("pinecone.Pinecone", return_value=mock_pc),
        patch("app.storage.s3.S3DocumentStorage.ensure_bucket", new=AsyncMock()),
        patch("app.conversations.repository.ConversationRepository.ensure_indexes", new=AsyncMock()),
    ):
        from app.retrieval.retriever import get_retriever
        get_retriever.cache_clear()

        from app.main import app
        with TestClient(app) as c:
            yield c

        get_retriever.cache_clear()
