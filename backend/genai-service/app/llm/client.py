"""Backward-compatible facade. New application code should inject LLMService."""
import litellm  # retained so existing tests/integrations can patch this module path
from app.core.config import get_settings
from app.llm.providers.litellm import LiteLLMProvider
from app.llm.service import LLMService
from app.rag.context_builder import ContextBuilder
from app.rag.prompt_builder import PromptBuilder

settings = get_settings()

class LLMClient:
    def __init__(self):
        self.model = settings.llm_model
        provider = LiteLLMProvider(api_base=settings.litellm_api_base, api_key=settings.litellm_api_key)
        # Preserve patchability of app.llm.client.litellm for legacy callers.
        provider_litellm = __import__("app.llm.providers.litellm", fromlist=["litellm"])
        provider_litellm.litellm = litellm
        self._service = LLMService(provider=provider)
        self._context = ContextBuilder(); self._prompts = PromptBuilder()

    async def generate(self, question: str, context_chunks: list[dict]) -> str:
        result = await self._service.generate(self._prompts.build_query(question, self._context.build(context_chunks)), task="rag")
        return result.content

    async def chat(self, messages: list[dict], context_chunks: list[dict]) -> str:
        result = await self._service.generate(self._prompts.build_chat(messages, self._context.build(context_chunks)), task="rag-chat")
        return result.content
