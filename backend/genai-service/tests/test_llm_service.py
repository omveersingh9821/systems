import json
from unittest.mock import AsyncMock
import pytest
from pydantic import BaseModel
from app.llm.config import LLMConfig
from app.llm.cost import LiteLLMCostCalculator
from app.llm.exceptions import LLMAuthenticationError, LLMResponseError, LLMTransientError
from app.llm.routing import ModelRouter
from app.llm.schemas import LLMResponse, LLMStreamChunk, TokenUsage
from app.llm.service import LLMService

def config(**values):
    return LLMConfig(provider="litellm", model="primary", temperature=.1, max_tokens=100,
        timeout=1, max_retries=values.pop("max_retries", 2), retry_base_seconds=.01,
        fallback_model=values.pop("fallback_model", None), **values)

class MockProvider:
    name = "mock"
    def __init__(self, results): self.results=list(results); self.models=[]
    async def generate(self, messages, model, **kwargs):
        self.models.append(model); value=self.results.pop(0)
        if isinstance(value, Exception): raise value
        return value
    async def generate_stream(self, messages, model, **kwargs):
        self.models.append(model)
        for value in self.results:
            if isinstance(value, Exception): raise value
            yield value

@pytest.mark.asyncio
async def test_retry_uses_exponential_backoff_and_normalizes_usage():
    response=LLMResponse(content="ok", model="primary", usage=TokenUsage(input_tokens=2, output_tokens=3))
    provider=MockProvider([LLMTransientError(), LLMTransientError(), response]); sleep=AsyncMock()
    result=await LLMService(provider=provider, config=config(), sleep=sleep).generate([{"role":"user","content":"hello"}])
    assert [call.args[0] for call in sleep.await_args_list] == [.01, .02]
    assert result.usage.total_tokens == 5 and result.retry_count == 2

@pytest.mark.asyncio
async def test_fallback_only_after_transient_primary_failure():
    provider=MockProvider([LLMTransientError(), LLMResponse(content="ok", model="fallback")])
    result=await LLMService(provider=provider, config=config(max_retries=0, fallback_model="fallback")).generate([{"role":"user","content":"hello"}])
    assert provider.models == ["primary", "fallback"] and result.fallback_used

@pytest.mark.asyncio
async def test_authentication_error_is_not_retried_or_fallbacked():
    provider=MockProvider([LLMAuthenticationError()]); sleep=AsyncMock()
    with pytest.raises(LLMAuthenticationError):
        await LLMService(provider=provider, config=config(fallback_model="fallback"), sleep=sleep).generate([{"role":"user","content":"hello"}])
    sleep.assert_not_awaited(); assert provider.models == ["primary"]

def test_model_router_returns_configured_models():
    route=ModelRouter(config(fallback_model="fallback")).route(task="rag", tenant_id="t1")
    assert (route.primary, route.fallback) == ("primary", "fallback")

class Answer(BaseModel): answer: str

@pytest.mark.asyncio
async def test_structured_output_is_validated():
    provider=MockProvider([LLMResponse(content=json.dumps({"answer":"yes"}), model="primary")])
    result=await LLMService(provider=provider, config=config()).generate_structured([{"role":"user","content":"hello"}], Answer)
    assert result.data == {"answer":"yes"}
    provider=MockProvider([LLMResponse(content='{"wrong":1}', model="primary")])
    with pytest.raises(LLMResponseError):
        await LLMService(provider=provider, config=config()).generate_structured([{"role":"user","content":"hello"}], Answer)

@pytest.mark.asyncio
async def test_streaming_is_provider_neutral():
    provider=MockProvider([LLMStreamChunk(content="a", model="primary"), LLMStreamChunk(content="b", model="primary", usage=TokenUsage(input_tokens=1, output_tokens=2))])
    chunks=[chunk async for chunk in LLMService(provider=provider, config=config()).generate_stream([{"role":"user","content":"hello"}])]
    assert "".join(c.content for c in chunks) == "ab" and chunks[-1].usage.total_tokens == 3

def test_unknown_cost_is_none():
    assert LiteLLMCostCalculator().estimate("definitely-not-a-real-model", 1, 1) is None
