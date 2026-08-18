"""
Health Route
============
GET /api/v1/health

Returns service status and dependency checks.
Used by Docker health checks, load balancers, and the frontend status panel.
"""

from fastapi import APIRouter
import redis.asyncio as aioredis

from app.core.config import get_settings
from app.retrieval.retriever import get_retriever

router = APIRouter()
settings = get_settings()


@router.get("/health")
async def health():
    checks: dict[str, str] = {}

    # ── Redis ─────────────────────────────────────────────────────────────────
    try:
        r = aioredis.from_url(settings.redis_url, socket_connect_timeout=2)
        await r.ping()
        await r.aclose()
        checks["redis"] = "ok"
    except Exception:
        checks["redis"] = "unavailable"

    # ── Pinecone ──────────────────────────────────────────────────────────────
    try:
        await get_retriever().ping()
        checks["pinecone"] = "ok"
    except Exception:
        checks["pinecone"] = "unavailable"

    overall = "ok" if all(v == "ok" for v in checks.values()) else "degraded"

    return {
        "status": overall,
        "service": "genai-service",
        "checks": checks,
    }
