import pytest
from pydantic import BaseModel, Field, ValidationError

from app.agents.context import ToolExecutionContext
from app.agents.exceptions import AgentToolError
from app.agents.registry import ToolRegistry


class Args(BaseModel):
    query: str = Field(min_length=1)


class FakeTool:
    name = "fake_search"
    description = "A test search tool"
    arguments_schema = Args
    required_permission = "genai:agents:use"

    def definition(self):
        return {"type": "function", "function": {"name": self.name, "description": self.description,
            "parameters": self.arguments_schema.model_json_schema()}}

    async def execute(self, arguments, *, owner_id):
        return {"owner_id": owner_id, "answer": arguments.query}


@pytest.mark.asyncio
async def test_registry_resolves_validates_authorizes_and_executes():
    registry = ToolRegistry([FakeTool()])
    result = await registry.execute("fake_search", Args(query="leave"), context=ToolExecutionContext(
        user_id="u1", execution_id="e1", permissions={"genai:agents:use"}, authorization_required=True))
    assert result == {"owner_id": "u1", "answer": "leave"}


@pytest.mark.asyncio
async def test_unknown_tool_and_authorization_are_rejected():
    registry = ToolRegistry([FakeTool()])
    with pytest.raises(AgentToolError):
        await registry.execute("missing", Args(query="x"), context=ToolExecutionContext(user_id="u", execution_id="e"))
    with pytest.raises(AgentToolError):
        await registry.execute("fake_search", Args(query="x"), context=ToolExecutionContext(
            user_id="u", execution_id="e", permissions=set(), authorization_required=True))


def test_invalid_tool_arguments_are_rejected_before_execution():
    with pytest.raises(ValidationError):
        Args(query="")

