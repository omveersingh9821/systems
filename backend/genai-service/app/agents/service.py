from uuid import uuid4
from collections.abc import AsyncIterator
import structlog
from pydantic import ValidationError
from app.agents.config import AgentConfig, get_agent_config
from app.agents.checkpoints import CheckpointProvider, MongoCheckpointProvider
from app.agents.registry import ToolRegistry
from app.agents.runner import AgentRunner
from app.agents.executions import get_execution, save_execution
from app.agents.schemas import AgentExecutionEvent, AgentMessage, AgentState
from app.agents.approvals import ApprovalService
from app.agents.multi_agent import MultiAgentService
from app.conversations.exceptions import ConversationStoreUnavailable

log = structlog.get_logger()


class AgentService:
    def __init__(self, runner: AgentRunner | None = None, registry: ToolRegistry | None = None,
                 config: AgentConfig | None = None, checkpoint_provider: CheckpointProvider | None = None):
        self.config = config or get_agent_config()
        self.registry = registry or ToolRegistry()
        self.runner = runner or AgentRunner(registry=self.registry, config=self.config)
        self.checkpoint_provider = checkpoint_provider or MongoCheckpointProvider()
        self.approval_service = ApprovalService()

    async def _approval_callback(self, *, owner_id: str):
        async def request(state, tool, call):
            return await self.approval_service.request(owner_id=owner_id,
                execution_id=state.execution_id or state.request_id, thread_id=state.thread_id,
                tool_name=call.tool_name, arguments=call.arguments,
                risk_level=getattr(tool, "risk_level", "READ"),
                policy_summary="This tool is classified as requiring human approval.")
        return request

    async def run(self, question: str, *, owner_id: str, conversation_id=None, max_iterations=None,
                  permissions: set[str] | None = None, thread_id: str | None = None,
                  execution_mode: str = "single_agent"):
        if execution_mode == "multi_agent":
            state = await MultiAgentService(registry=self.registry).run(question, owner_id=owner_id,
                thread_id=thread_id or str(uuid4()), permissions=permissions,
                max_iterations=max_iterations or self.config.max_iterations)
            if self.config.checkpoint_enabled:
                await self.checkpoint_provider.save(owner_id=owner_id, thread_id=state.thread_id or thread_id or "",
                    execution_id=state.execution_id or state.request_id, state=state)
            return save_execution(state, owner_id)
        thread_id = thread_id or str(uuid4())
        initial_messages: list[AgentMessage] = []
        if self.config.checkpoint_enabled:
            try:
                checkpoint = await self.checkpoint_provider.load(owner_id=owner_id, thread_id=thread_id)
                if checkpoint:
                    initial_messages = [AgentMessage.model_validate(message)
                                        for message in checkpoint.get("state", {}).get("messages", [])]
            except (ConversationStoreUnavailable, ValidationError) as exc:
                log.warning("agent.checkpoint_load_failed", thread_id=thread_id, error_type=type(exc).__name__)

        checkpoint_failure_logged = False
        async def persist(state: AgentState):
            nonlocal checkpoint_failure_logged
            if not self.config.checkpoint_enabled:
                return
            try:
                await self.checkpoint_provider.save(owner_id=owner_id, thread_id=thread_id,
                                                    execution_id=state.execution_id or state.request_id, state=state)
            except Exception as exc:
                if not checkpoint_failure_logged:
                    log.warning("agent.checkpoint_save_failed", thread_id=thread_id, execution_id=state.execution_id,
                                error_type=type(exc).__name__)
                    checkpoint_failure_logged = True
        state = await self.runner.run(question, owner_id=owner_id, conversation_id=conversation_id,
            max_iterations=max_iterations, permissions=permissions, thread_id=thread_id,
            initial_messages=initial_messages, checkpoint_callback=persist,
            approval_callback=await self._approval_callback(owner_id=owner_id))
        return save_execution(state, owner_id)

    async def stream(self, question: str, *, owner_id: str, conversation_id=None, max_iterations=None,
                     permissions: set[str] | None = None, thread_id: str | None = None,
                     execution_mode: str = "single_agent") -> AsyncIterator[AgentExecutionEvent]:
        if execution_mode == "multi_agent":
            state = await MultiAgentService(registry=self.registry).run(question, owner_id=owner_id,
                thread_id=thread_id or str(uuid4()), permissions=permissions,
                max_iterations=max_iterations or self.config.max_iterations)
            if self.config.checkpoint_enabled:
                await self.checkpoint_provider.save(owner_id=owner_id, thread_id=state.thread_id or thread_id or "",
                    execution_id=state.execution_id or state.request_id, state=state)
            for event in state.events:
                yield event
            save_execution(state, owner_id)
            return
        thread_id = thread_id or str(uuid4())
        initial_messages: list[AgentMessage] = []
        if self.config.checkpoint_enabled:
            try:
                checkpoint = await self.checkpoint_provider.load(owner_id=owner_id, thread_id=thread_id)
                if checkpoint:
                    initial_messages = [AgentMessage.model_validate(message)
                                        for message in checkpoint.get("state", {}).get("messages", [])]
            except (ConversationStoreUnavailable, ValidationError) as exc:
                log.warning("agent.checkpoint_load_failed", thread_id=thread_id, error_type=type(exc).__name__)

        async def persist(state: AgentState):
            try:
                if self.config.checkpoint_enabled:
                    await self.checkpoint_provider.save(owner_id=owner_id, thread_id=thread_id,
                        execution_id=state.execution_id or state.request_id, state=state)
            except Exception as exc:
                log.warning("agent.checkpoint_save_failed", thread_id=thread_id, execution_id=state.execution_id,
                            error_type=type(exc).__name__)

        async for event in self.runner.run_stream(question, owner_id=owner_id, conversation_id=conversation_id,
                max_iterations=max_iterations, permissions=permissions, thread_id=thread_id,
                initial_messages=initial_messages, checkpoint_callback=persist,
                approval_callback=await self._approval_callback(owner_id=owner_id)):
            yield event
            pass

    async def approval(self, approval_id: str, *, owner_id: str):
        return await self.approval_service.get(owner_id=owner_id, approval_id=approval_id)

    async def decide_approval(self, approval_id: str, *, owner_id: str, approved: bool):
        approval = await self.approval_service.decide(owner_id=owner_id, approval_id=approval_id, approved=approved)
        if approval is None:
            return None
        checkpoint = await self.checkpoint_provider.load(owner_id=owner_id, thread_id=approval.thread_id or "")
        if not checkpoint:
            return {"approval": approval, "state": None, "resumed": False, "error": "CHECKPOINT_NOT_FOUND"}
        state = AgentState.model_validate({**checkpoint.get("state", {}),
            "execution_id": approval.execution_id, "thread_id": approval.thread_id,
            "max_iterations": checkpoint.get("state", {}).get("max_iterations", self.config.max_iterations),
            "request_id": approval.execution_id})
        if approval.status == "REJECTED":
            state.pending_approval_id = None
            state.pending_tool_call = None
            state.status = "COMPLETED"
            state.termination_reason = "approval_rejected"
            state.answer = "The requested action was not approved, so it was not executed."
            state.messages.append(AgentMessage(role="tool", name=approval.tool_name,
                content="The requested action was rejected by an authorized reviewer."))
        elif approval.status == "APPROVED" and state.pending_tool_call:
            pending = state.pending_tool_call
            tool = self.registry.resolve(pending.tool_name)
            arguments = tool.arguments_schema.model_validate(pending.arguments)
            result = await self.registry.execute(pending.tool_name, arguments,
                context=__import__("app.agents.context", fromlist=["ToolExecutionContext"]).ToolExecutionContext(
                    user_id=owner_id, execution_id=state.execution_id or approval.execution_id,
                    permissions={"genai:agents:use"}, authorization_required=False))
            pending.status = "COMPLETED"
            pending.result_summary = str(result)[:500]
            state.messages.append(AgentMessage(role="tool", name=approval.tool_name,
                tool_call_id=pending.id, content=str(result)[:12000]))
            state.pending_approval_id = None
            state.pending_tool_call = None
            state.status = "COMPLETED"
            state.termination_reason = "approval_resumed"
            state.answer = "The approved action was executed successfully."
            state.messages.append(AgentMessage(role="tool", name=approval.tool_name,
                content="Approved tool execution resumed."))
        await self.checkpoint_provider.save(owner_id=owner_id, thread_id=approval.thread_id or "",
            execution_id=state.execution_id or approval.execution_id, state=state)
        save_execution(state, owner_id)
        return {"approval": approval, "state": state, "resumed": approval.status == "APPROVED"}

    @staticmethod
    def execution(execution_id: str, owner_id: str):
        return get_execution(execution_id, owner_id)

    def tools(self):
        return self.registry.public_definitions()
