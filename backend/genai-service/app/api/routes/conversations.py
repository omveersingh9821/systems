"""Authenticated CRUD API for MongoDB-backed conversation history."""

from fastapi import APIRouter, Depends, HTTPException, Response, status

from app.api.deps import CurrentUser, get_current_user
from app.conversations.repository import get_conversation_repository
from app.conversations.schemas import ConversationDetail, ConversationListResponse
from app.conversations.exceptions import ConversationStoreUnavailable

router = APIRouter()


@router.get("", response_model=ConversationListResponse)
async def list_conversations(user: CurrentUser = Depends(get_current_user)):
    try:conversations = await get_conversation_repository().list_for_owner(user.userId)
    except ConversationStoreUnavailable as exc:raise HTTPException(status_code=503,detail="Conversation history is temporarily unavailable.") from exc
    return ConversationListResponse(conversations=conversations, total=len(conversations))


@router.get("/{conversation_id}", response_model=ConversationDetail)
async def get_conversation(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    try:conversation = await get_conversation_repository().get(conversation_id, user.userId)
    except ConversationStoreUnavailable as exc:raise HTTPException(status_code=503,detail="Conversation history is temporarily unavailable.") from exc
    if conversation is None:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return ConversationDetail(**conversation)


@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(conversation_id: str, user: CurrentUser = Depends(get_current_user)):
    try:deleted = await get_conversation_repository().delete(conversation_id, user.userId)
    except ConversationStoreUnavailable as exc:raise HTTPException(status_code=503,detail="Conversation history is temporarily unavailable.") from exc
    if not deleted:
        raise HTTPException(status_code=404, detail="Conversation not found.")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
