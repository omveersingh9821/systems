from fastapi import APIRouter, Depends, HTTPException
from app.agents import AgentService
from app.agents.schemas import AgentRunRequest, AgentState, AgentToolDefinition
from app.api.deps import CurrentUser, EffectivePermissions, get_current_user, require_permission
from app.core.config import get_settings

router = APIRouter()


@router.post("/runs", response_model=AgentState)
async def run_agent(body: AgentRunRequest, user: CurrentUser = Depends(get_current_user),
                    _permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    if not get_settings().agent_enabled:
        raise HTTPException(status_code=503, detail="Agentic AI is disabled.")
    return await AgentService().run(body.question, owner_id=user.userId,
        conversation_id=body.conversation_id, max_iterations=body.max_iterations)


@router.get("/tools", response_model=list[AgentToolDefinition])
async def list_tools(_permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    return AgentService().tools()


@router.get("/tools/health")
async def tool_health(_permissions: EffectivePermissions = Depends(require_permission("genai:agents:use"))):
    """Safe registry health; never executes tools or returns credentials."""
    service = AgentService()
    return {"status": "HEALTHY", "tools": service.registry.health()}
