from unittest.mock import AsyncMock
import pytest
from pydantic import BaseModel, Field
from app.agents.config import AgentConfig
from app.agents.registry import ToolRegistry
from app.agents.runner import AgentRunner
from app.agents.schemas import AgentStatus
from app.llm.schemas import LLMResponse, LLMToolCall


class Arguments(BaseModel):
    query: str = Field(min_length=1)
    top_k: int = Field(default=5, ge=1, le=20)


class FakeTool:
    name = "search_knowledge_base"
    description = "test search"
    arguments_schema = Arguments
    def definition(self):
        return {"type":"function","function":{"name":self.name,"description":self.description,
            "parameters":self.arguments_schema.model_json_schema()}}
    async def execute(self, arguments, *, owner_id):
        return {"answer":"18 days","owner":owner_id}


class FakeLLM:
    def __init__(self, responses): self.responses=list(responses); self.messages=[]
    async def generate_with_tools(self, messages, tools, *, task):
        self.messages.append(messages)
        return self.responses.pop(0)


def config(max_iterations=5):
    return AgentConfig(max_iterations=max_iterations,max_tool_calls=5,timeout_seconds=2,parallel_tools=True)


@pytest.mark.asyncio
async def test_agent_executes_validated_rag_tool_then_answers():
    llm=FakeLLM([LLMResponse(content="",model="m",tool_calls=[LLMToolCall(id="c1",name="search_knowledge_base",arguments={"query":"leave"})]),LLMResponse(content="Employees receive 18 days.",model="m")])
    state=await AgentRunner(llm_service=llm,registry=ToolRegistry([FakeTool()]),config=config()).run("How many?",owner_id="u1")
    assert state.status==AgentStatus.COMPLETED and state.current_iteration==2
    assert state.tool_calls[0].result_summary and state.answer=="Employees receive 18 days."
    assert any(message["role"]=="tool" for message in llm.messages[1])


@pytest.mark.asyncio
async def test_invalid_arguments_become_safe_tool_failure():
    llm=FakeLLM([LLMResponse(content="",model="m",tool_calls=[LLMToolCall(id="c1",name="search_knowledge_base",arguments={"query":"","top_k":999})]),LLMResponse(content="I could not search safely.",model="m")])
    state=await AgentRunner(llm_service=llm,registry=ToolRegistry([FakeTool()]),config=config()).run("question",owner_id="u1")
    assert state.status==AgentStatus.COMPLETED
    assert state.tool_calls[0].status.value=="FAILED"
    assert state.tool_calls[0].error=="Tool arguments or tool name were invalid."


@pytest.mark.asyncio
async def test_agent_loop_is_bounded():
    call=LLMResponse(content="",model="m",tool_calls=[LLMToolCall(id="c",name="search_knowledge_base",arguments={"query":"leave"})])
    state=await AgentRunner(llm_service=FakeLLM([call,call]),registry=ToolRegistry([FakeTool()]),config=config(2)).run("question",owner_id="u1")
    assert state.status==AgentStatus.MAX_ITERATIONS
    assert state.current_iteration==2 and state.termination_reason=="max_iterations"


def test_tool_registry_is_an_allowlist():
    registry=ToolRegistry([FakeTool()])
    assert registry.resolve("search_knowledge_base").name=="search_knowledge_base"
    with pytest.raises(Exception): registry.resolve("os.system")
