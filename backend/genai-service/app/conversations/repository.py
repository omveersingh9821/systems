"""MongoDB persistence and ownership enforcement for chat conversations."""

from datetime import datetime, timezone
from functools import lru_cache
from typing import Optional

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorClient
from pymongo import DESCENDING, ReturnDocument
from pymongo.errors import PyMongoError

from app.core.config import get_settings
from app.conversations.exceptions import ConversationStoreUnavailable


class ConversationRepository:
    def __init__(self):
        settings = get_settings()
        self._client = AsyncIOMotorClient(
            settings.mongodb_uri,
            serverSelectionTimeoutMS=5000,
        )
        self._collection = self._client[settings.mongodb_database]["conversations"]
        self._checkpoint_collection = self._client[settings.mongodb_database]["agent_checkpoints"]
        self._approval_collection = self._client[settings.mongodb_database]["agent_approvals"]

    async def ensure_indexes(self) -> None:
        await self._collection.create_index(
            [("owner_id", 1), ("updated_at", DESCENDING)],
            name="owner_updated_at",
        )
        await self._checkpoint_collection.create_index(
            [("owner_id", 1), ("thread_id", 1)], unique=True, name="owner_thread_checkpoint"
        )
        await self._approval_collection.create_index([("approval_id", 1)], unique=True, name="approval_id_unique")
        await self._approval_collection.create_index([("owner_id", 1), ("status", 1), ("requested_at", DESCENDING)])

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
        try:return await self._append_exchange(owner_id=owner_id,user_content=user_content,assistant_content=assistant_content,
            sources=sources,model=model,conversation_id=conversation_id)
        except PyMongoError as exc:raise ConversationStoreUnavailable("Conversation storage is unavailable.") from exc

    async def _append_exchange(self,*,owner_id:str,user_content:str,assistant_content:str,sources:list[dict],model:str,
                               conversation_id:Optional[str]=None)->str:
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
        try:
            cursor = self._collection.find({"owner_id": owner_id}).sort("updated_at", DESCENDING).limit(limit)
            return [self._serialize(document) async for document in cursor]
        except PyMongoError as exc:raise ConversationStoreUnavailable("Conversation storage is unavailable.") from exc

    async def get(self, conversation_id: str, owner_id: str) -> Optional[dict]:
        object_id = self._object_id(conversation_id)
        if not object_id:
            return None
        try:
            document = await self._collection.find_one({"_id": object_id, "owner_id": owner_id})
            return self._serialize(document) if document else None
        except PyMongoError as exc:raise ConversationStoreUnavailable("Conversation storage is unavailable.") from exc

    async def delete(self, conversation_id: str, owner_id: str) -> bool:
        object_id = self._object_id(conversation_id)
        if not object_id:
            return False
        try:
            result = await self._collection.delete_one({"_id": object_id, "owner_id": owner_id})
            return result.deleted_count == 1
        except PyMongoError as exc:raise ConversationStoreUnavailable("Conversation storage is unavailable.") from exc

    async def load_checkpoint(self, *, owner_id: str, thread_id: str) -> Optional[dict]:
        try:
            return await self._checkpoint_collection.find_one({"owner_id": owner_id, "thread_id": thread_id})
        except PyMongoError as exc:
            raise ConversationStoreUnavailable("Checkpoint storage is unavailable.") from exc

    async def save_checkpoint(self, *, owner_id: str, thread_id: str, execution_id: str, state: dict) -> None:
        now = datetime.now(timezone.utc)
        try:
            await self._checkpoint_collection.update_one(
                {"owner_id": owner_id, "thread_id": thread_id},
                {"$set": {"execution_id": execution_id, "state": state, "updated_at": now},
                 "$setOnInsert": {"owner_id": owner_id, "thread_id": thread_id, "created_at": now}},
                upsert=True,
            )
        except PyMongoError as exc:
            raise ConversationStoreUnavailable("Checkpoint storage is unavailable.") from exc

    async def create_approval(self, *, owner_id: str, approval: dict) -> dict:
        try:
            await self._approval_collection.insert_one({**approval, "owner_id": owner_id})
            return approval
        except PyMongoError as exc:
            raise ConversationStoreUnavailable("Approval storage is unavailable.") from exc

    async def get_approval(self, *, owner_id: str, approval_id: str) -> Optional[dict]:
        try:
            return await self._approval_collection.find_one({"owner_id": owner_id, "approval_id": approval_id})
        except PyMongoError as exc:
            raise ConversationStoreUnavailable("Approval storage is unavailable.") from exc

    async def decide_approval(self, *, owner_id: str, approval_id: str, status: str, decided_by: str) -> Optional[dict]:
        now = datetime.now(timezone.utc)
        try:
            result = await self._approval_collection.find_one_and_update(
                {"owner_id": owner_id, "approval_id": approval_id, "status": "PENDING"},
                {"$set": {"status": status, "decided_at": now, "decided_by": decided_by}},
                return_document=ReturnDocument.AFTER,
            )
            return result
        except PyMongoError as exc:
            raise ConversationStoreUnavailable("Approval storage is unavailable.") from exc


@lru_cache
def get_conversation_repository() -> ConversationRepository:
    return ConversationRepository()
