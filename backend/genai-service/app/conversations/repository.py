"""MongoDB persistence and ownership enforcement for chat conversations."""

from datetime import datetime, timezone
from functools import lru_cache
from typing import Optional

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import DESCENDING

from app.core.config import get_settings


class ConversationRepository:
    def __init__(self):
        settings = get_settings()
        self._client = AsyncIOMotorClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=5000,
        )
        self._collection = self._client[settings.mongodb_database]["conversations"]

    async def ensure_indexes(self) -> None:
        await self._collection.create_index(
            [("owner_id", 1), ("updated_at", DESCENDING)],
            name="owner_updated_at",
        )

    @staticmethod
    def _object_id(value: str) -> Optional[ObjectId]:
        return ObjectId(value) if ObjectId.is_valid(value) else None

    @staticmethod
    def _serialize(document: dict) -> dict:
        document = dict(document)
        document["conversation_id"] = str(document.pop("_id"))
        document["message_count"] = len(document.get("messages", []))
        return document

    async def append_exchange(
        self,
        *,
        owner_id: str,
        user_content: str,
        assistant_content: str,
        sources: list[dict],
        model: str,
        conversation_id: Optional[str] = None,
    ) -> str:
        now = datetime.now(timezone.utc)
        messages = [
            {"role": "user", "content": user_content, "sources": [], "model": None, "created_at": now},
            {"role": "assistant", "content": assistant_content, "sources": sources, "model": model, "created_at": now},
        ]

        object_id = self._object_id(conversation_id) if conversation_id else None
        if object_id:
            result = await self._collection.update_one(
                {"_id": object_id, "owner_id": owner_id},
                {"$push": {"messages": {"$each": messages}}, "$set": {"updated_at": now}},
            )
            if result.matched_count:
                return str(object_id)

        title = user_content.strip().replace("\n", " ")[:80] or "New conversation"
        result = await self._collection.insert_one(
            {
                "owner_id": owner_id,
                "title": title,
                "messages": messages,
                "created_at": now,
                "updated_at": now,
            }
        )
        return str(result.inserted_id)

    async def list_for_owner(self, owner_id: str, limit: int = 50) -> list[dict]:
        cursor = self._collection.find({"owner_id": owner_id}).sort("updated_at", DESCENDING).limit(limit)
        return [self._serialize(document) async for document in cursor]

    async def get(self, conversation_id: str, owner_id: str) -> Optional[dict]:
        object_id = self._object_id(conversation_id)
        if not object_id:
            return None
        document = await self._collection.find_one({"_id": object_id, "owner_id": owner_id})
        return self._serialize(document) if document else None

    async def delete(self, conversation_id: str, owner_id: str) -> bool:
        object_id = self._object_id(conversation_id)
        if not object_id:
            return False
        result = await self._collection.delete_one({"_id": object_id, "owner_id": owner_id})
        return result.deleted_count == 1


@lru_cache
def get_conversation_repository() -> ConversationRepository:
    return ConversationRepository()
