from types import SimpleNamespace
from unittest.mock import AsyncMock, patch
import pytest
from app.llm.exceptions import LLMAuthenticationError, LLMTimeoutError
from app.llm.providers.litellm import LiteLLMProvider
from app.llm.schemas import LLMMessage

@pytest.mark.asyncio
async def test_provider_normalizes_response_and_usage():
    raw=SimpleNamespace(model="vendor/model", usage=SimpleNamespace(prompt_tokens=7, completion_tokens=3, total_tokens=10),
        choices=[SimpleNamespace(message=SimpleNamespace(content="answer"), finish_reason="stop")])
    with patch("app.llm.providers.litellm.litellm.acompletion", new=AsyncMock(return_value=raw)):
        result=await LiteLLMProvider().generate([LLMMessage(role="user", content="hi")], "alias", temperature=.1, max_tokens=10, timeout=2)
    assert result.content == "answer" and result.model == "vendor/model"
    assert result.usage.model_dump() == {"input_tokens":7,"output_tokens":3,"total_tokens":10}

class Timeout(Exception): pass
class AuthenticationError(Exception): pass

@pytest.mark.asyncio
@pytest.mark.parametrize(("error", "expected"), [(Timeout(), LLMTimeoutError), (AuthenticationError(), LLMAuthenticationError)])
async def test_provider_normalizes_errors(error, expected):
    with patch("app.llm.providers.litellm.litellm.acompletion", new=AsyncMock(side_effect=error)):
        with pytest.raises(expected):
            await LiteLLMProvider().generate([LLMMessage(role="user", content="hi")], "m", temperature=.1, max_tokens=10, timeout=2)

@pytest.mark.asyncio
async def test_provider_normalizes_stream():
    async def stream():
        yield {"model":"m","choices":[{"delta":{"content":"hello"},"finish_reason":None}]}
        yield {"model":"m","choices":[],"usage":{"prompt_tokens":1,"completion_tokens":1,"total_tokens":2}}
    with patch("app.llm.providers.litellm.litellm.acompletion", new=AsyncMock(return_value=stream())):
        chunks=[c async for c in LiteLLMProvider().generate_stream([LLMMessage(role="user", content="hi")], "m", temperature=.1, max_tokens=10, timeout=2)]
    assert chunks[0].content == "hello" and chunks[-1].usage.total_tokens == 2

@pytest.mark.asyncio
async def test_provider_normalizes_native_tool_calls():
    function=SimpleNamespace(name="search_knowledge_base",arguments='{"query":"leave","top_k":5}')
    message=SimpleNamespace(content=None,tool_calls=[SimpleNamespace(id="call-1",function=function)])
    raw=SimpleNamespace(model="m",usage=None,choices=[SimpleNamespace(message=message,finish_reason="tool_calls")])
    with patch("app.llm.providers.litellm.litellm.acompletion",new=AsyncMock(return_value=raw)):
        result=await LiteLLMProvider().generate_with_tools([LLMMessage(role="user",content="hi")],"m",
            tools=[],temperature=.1,max_tokens=10,timeout=2)
    assert result.tool_calls[0].name=="search_knowledge_base"
    assert result.tool_calls[0].arguments=={"query":"leave","top_k":5}
