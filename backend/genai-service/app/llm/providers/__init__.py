from typing import AsyncIterator, Protocol, runtime_checkable
from app.llm.schemas import LLMMessage, LLMResponse, LLMStreamChunk

@runtime_checkable
class LLMProvider(Protocol):
    name: str
    async def generate(self, messages: list[LLMMessage], model: str, *, temperature: float, max_tokens: int, timeout: float) -> LLMResponse: ...
    def generate_stream(self, messages: list[LLMMessage], model: str, *, temperature: float, max_tokens: int, timeout: float) -> AsyncIterator[LLMStreamChunk]: ...
    async def generate_with_tools(self, messages: list[LLMMessage], model: str, *, tools: list[dict], temperature: float, max_tokens: int, timeout: float) -> LLMResponse: ...

from app.llm.providers.litellm import LiteLLMProvider
__all__ = ["LLMProvider", "LiteLLMProvider"]
