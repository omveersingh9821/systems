"""Durable, backend-enforced approval records for risky tool calls."""
import json
from datetime import datetime, timezone
from uuid import uuid4
from app.agents.schemas import ApprovalRequest
from app.conversations.repository import ConversationRepository, get_conversation_repository


class ApprovalService:
    def __init__(self, repository: ConversationRepository | None = None):
        self.repository = repository or get_conversation_repository()

    async def request(self, *, owner_id: str, execution_id: str, thread_id: str | None,
                      tool_name: str, arguments: dict, risk_level: str, policy_summary: str) -> ApprovalRequest:
        safe = {}
        for key, value in arguments.items():
            rendered = str(value)
            safe[key] = rendered[:500] if len(rendered) > 500 else value
        now = datetime.now(timezone.utc)
        approval = ApprovalRequest(approval_id=str(uuid4()), execution_id=execution_id,
            thread_id=thread_id, tool_name=tool_name, input_summary=safe,
            risk_level=risk_level, policy_summary=policy_summary, status="PENDING", requested_at=now)
        await self.repository.create_approval(owner_id=owner_id, approval=approval.model_dump(mode="json"))
        return approval

    async def get(self, *, owner_id: str, approval_id: str) -> ApprovalRequest | None:
        document = await self.repository.get_approval(owner_id=owner_id, approval_id=approval_id)
        return ApprovalRequest.model_validate(document) if document else None

    async def decide(self, *, owner_id: str, approval_id: str, approved: bool) -> ApprovalRequest | None:
        status = "APPROVED" if approved else "REJECTED"
        document = await self.repository.decide_approval(owner_id=owner_id, approval_id=approval_id,
                                                          status=status, decided_by=owner_id)
        return ApprovalRequest.model_validate(document) if document else None
