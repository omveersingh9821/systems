"""Redis cache-aside layer for per-user S3 document listings."""

import json
from datetime import datetime
from functools import lru_cache
from typing import Optional

import redis.asyncio as redis
import structlog

from app.core.config import get_settings

log = structlog.get_logger()


class DocumentListCache:
    """Caches S3 list results; all failures safely degrade to cache misses."""

    def __init__(self):
        settings = get_settings()
        self.ttl_seconds = settings.s3_cache_ttl_seconds
        self._redis = redis.from_url(
            settings.redis_url,
            encoding="utf-8",
            decode_responses=True,
            socket_connect_timeout=1,
            socket_timeout=1,
        )

    @staticmethod
    def _key(owner_id: str) -> str:
        return f"genai:s3-documents:{owner_id}"

    async def get(self, owner_id: str) -> Optional[list[dict]]:
        try:
            value = await self._redis.get(self._key(owner_id))
            if value is None:
                log.info("s3_list_cache.miss", owner_id=owner_id)
                return None
            log.info("s3_list_cache.hit", owner_id=owner_id)
            return json.loads(value)
        except Exception as exc:
            log.warning("s3_list_cache.unavailable", operation="get", error=str(exc))
            return None

    async def set(self, owner_id: str, documents: list[dict]) -> None:
        def serialize(value):
            if isinstance(value, datetime):
                return value.isoformat()
            raise TypeError(f"Cannot serialize {type(value).__name__}")

        try:
            await self._redis.setex(
                self._key(owner_id),
                self.ttl_seconds,
                json.dumps(documents, default=serialize),
            )
            log.info(
                "s3_list_cache.set",
                owner_id=owner_id,
                count=len(documents),
                ttl_seconds=self.ttl_seconds,
            )
        except Exception as exc:
            log.warning("s3_list_cache.unavailable", operation="set", error=str(exc))

    async def invalidate(self, owner_id: str) -> None:
        try:
            await self._redis.delete(self._key(owner_id))
            log.info("s3_list_cache.invalidated", owner_id=owner_id)
        except Exception as exc:
            log.warning("s3_list_cache.unavailable", operation="delete", error=str(exc))


@lru_cache
def get_document_list_cache() -> DocumentListCache:
    return DocumentListCache()
