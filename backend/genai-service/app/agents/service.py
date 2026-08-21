from app.agents.config import AgentConfig, get_agent_config
from app.agents.registry import ToolRegistry
from app.agents.runner import AgentRunner


class AgentService:
    def __init__(self, runner: AgentRunner | None = None, registry: ToolRegistry | None = None,
                 config: AgentConfig | None = None):
        self.config = config or get_agent_config()
        self.registry = registry or ToolRegistry()
        self.runner = runner or AgentRunner(registry=self.registry, config=self.config)

    async def run(self, question: str, *, owner_id: str, conversation_id=None, max_iterations=None):
        return await self.runner.run(question, owner_id=owner_id, conversation_id=conversation_id,
            max_iterations=max_iterations)

    def tools(self):
        return self.registry.public_definitions()
