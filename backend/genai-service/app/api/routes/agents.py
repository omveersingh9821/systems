import asyncio
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from app.agents import AgentService
from app.agents.schemas import AgentRunRequest, AgentState, AgentToolDefinition, ThreadCheckpointSummary, ApprovalDecision, ApprovalRequest
from app.api.deps import CurrentUser, EffectivePermissions, get_current_user, require_permission
from app.core.config import get_settings
from app.api.sse import format_sse

router = APIRouter()


@router.post("/execute/stream")
async def stream_agent(body: AgentRunRequest, user: CurrentUser = Depends(get_current_user),
                       _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    if not get_settings().agent_enabled:
        raise HTTPException(status_code=503, detail="Agentic AI is disabled.")

    async def event_generator():
        try:
            async for event in AgentService().stream(
                body.question, owner_id=user.userId, conversation_id=body.conversation_id,
                max_iterations=body.max_iterations, thread_id=body.thread_id,
                permissions=set(_permissions.permissions) | {"genai:agents:use"},
                execution_mode=body.execution_mode,
            ):
                event_name = event.event_type.value if event.event_type else event.type
                yield format_sse(event_name, event.model_dump(mode="json"))
        except asyncio.CancelledError:
            raise
        except Exception:
            yield format_sse("error", {"code": "AGENT_STREAM_FAILED", "message": "The agent stream failed."})

    return StreamingResponse(event_generator(), media_type="text/event-stream", headers={
        "Cache-Control": "no-cache", "Connection": "keep-alive", "X-Accel-Buffering": "no",
    })


@router.post("/runs", response_model=AgentState)
async def run_agent(body: AgentRunRequest, user: CurrentUser = Depends(get_current_user),
                    _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    if not get_settings().agent_enabled:
        raise HTTPException(status_code=503, detail="Agentic AI is disabled.")
    return await AgentService().run(body.question, owner_id=user.userId,
        conversation_id=body.conversation_id, max_iterations=body.max_iterations,
        permissions=set(_permissions.permissions) | {"genai:agents:use"}, thread_id=body.thread_id,
        execution_mode=body.execution_mode)


@router.get("/threads/{thread_id}", response_model=ThreadCheckpointSummary)
async def get_thread_checkpoint(thread_id: str, user: CurrentUser = Depends(get_current_user),
                                _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    if not get_settings().agent_checkpoint_enabled:
        raise HTTPException(status_code=404, detail="Thread checkpointing is disabled.")
    checkpoint = await AgentService().checkpoint_provider.load(owner_id=user.userId, thread_id=thread_id)
    if checkpoint is None:
        raise HTTPException(status_code=404, detail="Thread was not found.")
    state = checkpoint.get("state", {})
    return ThreadCheckpointSummary(thread_id=thread_id, latest_execution_id=checkpoint.get("execution_id"),
        message_count=len(state.get("messages", [])), status=state.get("status"), updated_at=checkpoint.get("updated_at"))


@router.get("/executions/{execution_id}", response_model=AgentState)
async def get_agent_execution(execution_id: str, user: CurrentUser = Depends(get_current_user),
                              _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    state = AgentService.execution(execution_id, user.userId)
    if state is None:
        raise HTTPException(status_code=404, detail="Agent execution was not found.")
    return state


@router.get("/approvals/{approval_id}", response_model=ApprovalRequest)
async def get_approval(approval_id: str, user: CurrentUser = Depends(get_current_user),
                       _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    approval = await AgentService().approval(approval_id, owner_id=user.userId)
    if approval is None:
        raise HTTPException(status_code=404, detail="Approval request was not found.")
    return approval


@router.post("/approvals/{approval_id}/approve")
async def approve(approval_id: str, body: ApprovalDecision | None = None,
                  user: CurrentUser = Depends(get_current_user),
                  _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    result = await AgentService().decide_approval(approval_id, owner_id=user.userId, approved=True)
    if result is None:
        raise HTTPException(status_code=409, detail="Approval was already decided or is unavailable.")
    return result


@router.post("/approvals/{approval_id}/reject")
async def reject(approval_id: str, body: ApprovalDecision | None = None,
                 user: CurrentUser = Depends(get_current_user),
                 _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    result = await AgentService().decide_approval(approval_id, owner_id=user.userId, approved=False)
    if result is None:
        raise HTTPException(status_code=409, detail="Approval was already decided or is unavailable.")
    return result


@router.get("/tools", response_model=list[AgentToolDefinition])
async def list_tools(_permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    return AgentService().tools()


@router.get("/tools/health")
async def tool_health(_permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    """Safe registry health; never executes tools or returns credentials."""
    service = AgentService()
    return {"status": "HEALTHY", "tools": service.registry.health()}
