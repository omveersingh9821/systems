from app.agents.exceptions import AgentToolError
from app.agents.context import ToolExecutionContext
from app.agents.tools import AgentTool, SearchKnowledgeBaseTool


class ToolRegistry:
    def __init__(self, tools: list[AgentTool] | None = None):
        self._tools = {tool.name: tool for tool in (tools or [SearchKnowledgeBaseTool()])}

    def definitions(self) -> list[dict]:
        return [tool.definition() for tool in self._tools.values()]

    def public_definitions(self) -> list[dict]:
        return [{"name": tool.name, "description": tool.description,
            "input_schema": tool.arguments_schema.model_json_schema(), "status": "AVAILABLE",
            "health": "HEALTHY", "execution_mode": "BOUNDED",
            "permission": "knowledge_base.search", "provider": "genai-service",
            "tags": ["rag", "retrieval", "knowledge-base"], "owner_name": "GenAI Service Team",
            "risk_level": getattr(tool, "risk_level", "READ"), "approval_policy": getattr(tool, "approval_policy", "ALLOW")} for tool in self._tools.values()]

    def health(self) -> list[dict]:
        return [{"name": tool.name, "description": tool.description,
            "input_schema": tool.arguments_schema.model_json_schema(), "status": "AVAILABLE", "health": "HEALTHY",
            "execution_mode": "BOUNDED", "permission": "knowledge_base.search",
            "provider": "genai-service", "tags": ["rag", "retrieval", "knowledge-base"],
            "owner_name": "GenAI Service Team", "risk_level": getattr(tool, "risk_level", "READ"),
            "approval_policy": getattr(tool, "approval_policy", "ALLOW")} for tool in self._tools.values()]

    def resolve(self, name: str) -> AgentTool:
        tool = self._tools.get(name)
        if tool is None:
            raise AgentToolError(f"Unknown tool: {name}")
        return tool

    async def execute(self, name: str, arguments, *, context: ToolExecutionContext):
        """Resolve, authorize, and execute one tool through the allow-list."""
        tool = self.resolve(name)
        required_permission = getattr(tool, "required_permission", "genai:agents:use")
        if not context.can_execute(required_permission):
            raise AgentToolError("Tool execution is not authorized.")
        return await tool.execute(arguments, owner_id=context.user_id)
