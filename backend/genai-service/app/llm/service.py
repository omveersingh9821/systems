"""Provider-neutral LLM orchestration: validation, retry, fallback and metadata."""

import asyncio, time
from collections.abc import AsyncIterator, Awaitable, Callable
import structlog
from pydantic import BaseModel, ValidationError
from app.llm.config import LLMConfig, get_llm_config
from app.llm.cost import CostCalculator, LiteLLMCostCalculator
from app.llm.exceptions import LLMResponseError, LLMTransientError
from app.llm.providers import LLMProvider, LiteLLMProvider
from app.llm.routing import ModelRouter
from app.llm.schemas import LLMMessage, LLMResponse, LLMStreamChunk, StructuredLLMResponse
from app.core.config import get_settings
from app.observability import get_observability

log = structlog.get_logger()

class LLMService:
    def __init__(self, provider: LLMProvider | None = None, config: LLMConfig | None = None,
                 router: ModelRouter | None = None, cost_calculator: CostCalculator | None = None,
                 sleep: Callable[[float], Awaitable[None]] = asyncio.sleep):
        self.config = config or get_llm_config()
        settings = get_settings()
        self.provider = provider or LiteLLMProvider(api_base=settings.litellm_api_base, api_key=settings.litellm_api_key)
        self.router = router or ModelRouter(self.config)
        self.cost_calculator = cost_calculator or LiteLLMCostCalculator()
        self.sleep = sleep

    def _messages(self, messages) -> list[LLMMessage]:
        try: return [m if isinstance(m, LLMMessage) else LLMMessage.model_validate(m) for m in messages]
        except ValidationError as exc: raise LLMResponseError("Invalid messages") from exc

    async def _attempt(self, messages, model):
        obs = get_observability()
        for attempt in range(self.config.max_retries + 1):
            with obs.span(f"llm.attempt_{attempt + 1}", kind="generation", model=model, attributes={
                "gen_ai.operation.name":"chat","gen_ai.provider.name":self.provider.name,
                "gen_ai.request.model":model,"llm.attempt":attempt + 1,
            }) as span:
                try:
                    result = await self.provider.generate(messages, model, temperature=self.config.temperature,
                        max_tokens=self.config.max_tokens, timeout=self.config.timeout)
                    span.set(**{"gen_ai.response.finish_reasons":[result.finish_reason] if result.finish_reason else None})
                    return result, attempt
                except LLMTransientError:
                    if attempt >= self.config.max_retries: raise
                    obs.count("retry_count",1,provider=self.provider.name,model=model)
                    await self.sleep(self.config.retry_base_seconds * (2 ** attempt))

    async def generate(self, messages, *, task=None, tenant_id=None) -> LLMResponse:
        obs=get_observability()
        route=self.router.route(task=task,tenant_id=tenant_id)
        with obs.span("llm.generate",kind="generation",model=route.primary,attributes={
            "gen_ai.operation.name":"chat","gen_ai.provider.name":self.provider.name,
            "gen_ai.request.model":route.primary,"llm.fallback.configured":bool(route.fallback),
        },content={"input":[m.model_dump() if isinstance(m,LLMMessage) else m for m in messages]}) as span:
            try:
                result=await self._generate_impl(messages,task=task,tenant_id=tenant_id)
                usage=result.usage
                span.set(**{"gen_ai.response.model":result.model,
                    "gen_ai.usage.input_tokens":usage.input_tokens if usage else None,
                    "gen_ai.usage.output_tokens":usage.output_tokens if usage else None,
                    "gen_ai.response.finish_reasons":[result.finish_reason] if result.finish_reason else None,
                    "llm.retry_count":result.retry_count,"llm.fallback.used":result.fallback_used,
                    "llm.estimated_cost":result.estimated_cost})
                if usage:
                    if usage.input_tokens is not None: obs.count("llm_input_tokens",usage.input_tokens,model=result.model)
                    if usage.output_tokens is not None: obs.count("llm_output_tokens",usage.output_tokens,model=result.model)
                obs.observe("llm_latency",result.latency_seconds or 0,provider=self.provider.name,model=result.model)
                if result.fallback_used: obs.count("fallback_count",1,provider=self.provider.name,model=result.model)
                return result
            except Exception:
                obs.observe("llm_latency",0,provider=self.provider.name,model=route.primary,status="error")
                raise

    async def _generate_impl(self, messages, *, task=None, tenant_id=None) -> LLMResponse:
        validated = self._messages(messages); route = self.router.route(task=task, tenant_id=tenant_id); started = time.perf_counter()
        fallback = False
        try: response, retries = await self._attempt(validated, route.primary)
        except LLMTransientError:
            if not route.fallback: raise
            fallback = True; response, fallback_retries = await self._attempt(validated, route.fallback)
            retries = self.config.max_retries + fallback_retries
        response.latency_seconds = time.perf_counter() - started
        response.retry_count = retries; response.fallback_used = fallback
        if response.usage and response.usage.input_tokens is not None and response.usage.output_tokens is not None:
            response.estimated_cost = self.cost_calculator.estimate(response.model, response.usage.input_tokens, response.usage.output_tokens)
        log.info("llm.completed", provider=self.provider.name, model=response.model, latency=response.latency_seconds,
            input_tokens=response.usage.input_tokens if response.usage else None, output_tokens=response.usage.output_tokens if response.usage else None,
            total_tokens=response.usage.total_tokens if response.usage else None, estimated_cost=response.estimated_cost,
            retry_count=response.retry_count, fallback_used=fallback)
        return response

    async def generate_structured(self, messages, schema: type[BaseModel]) -> StructuredLLMResponse:
        import json
        response = await self.generate(messages)
        try: parsed = schema.model_validate(json.loads(response.content))
        except (ValueError, ValidationError) as exc: raise LLMResponseError("Structured response validation failed") from exc
        return StructuredLLMResponse(data=parsed.model_dump(), metadata=response)

    async def generate_with_tools(self, messages, tools: list[dict], *, task="agent") -> LLMResponse:
        """Provider-neutral native tool selection with existing routing and metadata."""
        validated = self._messages(messages)
        route = self.router.route(task=task)
        started = time.perf_counter()
        models = [route.primary] + ([route.fallback] if route.fallback else [])
        last_error = None
        retries = 0
        for model_index, model in enumerate(models):
            for attempt in range(self.config.max_retries + 1):
                try:
                    method = getattr(self.provider, "generate_with_tools", None)
                    if method is None:
                        raise LLMResponseError("The configured provider does not support tools")
                    result = await method(validated, model, tools=tools, temperature=self.config.temperature,
                        max_tokens=self.config.max_tokens, timeout=self.config.timeout)
                    result.latency_seconds = time.perf_counter() - started
                    result.retry_count = retries
                    result.fallback_used = model_index > 0
                    return result
                except LLMTransientError as exc:
                    last_error = exc
                    if attempt < self.config.max_retries:
                        retries += 1
                        await self.sleep(self.config.retry_base_seconds * (2 ** attempt))
                    else:
                        break
        if last_error:
            raise last_error
        raise LLMResponseError("Tool-capable generation failed")

    async def generate_stream(self, messages, *, task=None, tenant_id=None, tools=None) -> AsyncIterator[LLMStreamChunk]:
        obs=get_observability(); route=self.router.route(task=task,tenant_id=tenant_id)
        with obs.span("llm.generate",kind="generation",model=route.primary,attributes={
            "gen_ai.operation.name":"chat","gen_ai.provider.name":self.provider.name,
            "gen_ai.request.model":route.primary,"gen_ai.request.stream":True,
            "llm.fallback.configured":bool(route.fallback),
        },content={"input":[m.model_dump() if isinstance(m,LLMMessage) else m for m in messages]}) as span:
            final=None
            async for chunk in self._generate_stream_impl(messages,task=task,tenant_id=tenant_id,tools=tools):
                final=chunk if chunk.latency_seconds is not None else final
                yield chunk
            if final:
                usage=final.usage
                span.set(**{"gen_ai.response.model":final.model,
                    "gen_ai.usage.input_tokens":usage.input_tokens if usage else None,
                    "gen_ai.usage.output_tokens":usage.output_tokens if usage else None,
                    "llm.retry_count":final.retry_count,"llm.fallback.used":final.fallback_used,
                    "llm.estimated_cost":final.estimated_cost})
                obs.observe("llm_latency",final.latency_seconds or 0,provider=self.provider.name,model=final.model or route.primary)
                if usage and usage.input_tokens is not None: obs.count("llm_input_tokens",usage.input_tokens,model=final.model or route.primary)
                if usage and usage.output_tokens is not None: obs.count("llm_output_tokens",usage.output_tokens,model=final.model or route.primary)
                if final.fallback_used: obs.count("fallback_count",1,model=final.model or route.primary)

    async def _generate_stream_impl(self, messages, *, task=None, tenant_id=None, tools=None) -> AsyncIterator[LLMStreamChunk]:
        validated = self._messages(messages); route = self.router.route(task=task, tenant_id=tenant_id); started = time.perf_counter()
        # Streaming cannot safely retry after tokens have reached the client. Retry/fallback only before the first token.
        models = [route.primary] + ([route.fallback] if route.fallback else [])
        last_error = None
        total_retries = 0
        for model_index, model in enumerate(models):
            for attempt in range(self.config.max_retries + 1):
                emitted = False
                try:
                    final_usage = None
                    async for chunk in self.provider.generate_stream(validated, model, temperature=self.config.temperature,
                            max_tokens=self.config.max_tokens, timeout=self.config.timeout, tools=tools):
                        emitted = emitted or bool(chunk.content)
                        if chunk.usage:
                            final_usage = chunk.usage
                            chunk.latency_seconds = time.perf_counter() - started
                            chunk.retry_count = total_retries
                            chunk.fallback_used = model_index > 0
                            if chunk.usage.input_tokens is not None and chunk.usage.output_tokens is not None:
                                chunk.estimated_cost = self.cost_calculator.estimate(model, chunk.usage.input_tokens, chunk.usage.output_tokens)
                        yield chunk
                    latency = time.perf_counter() - started
                    estimated_cost = None
                    if final_usage and final_usage.input_tokens is not None and final_usage.output_tokens is not None:
                        estimated_cost = self.cost_calculator.estimate(model, final_usage.input_tokens, final_usage.output_tokens)
                    log.info("llm.stream_completed", provider=self.provider.name, model=model, latency=latency,
                        input_tokens=final_usage.input_tokens if final_usage else None,
                        output_tokens=final_usage.output_tokens if final_usage else None,
                        total_tokens=final_usage.total_tokens if final_usage else None, estimated_cost=estimated_cost,
                        retry_count=total_retries, fallback_used=model_index > 0)
                    yield LLMStreamChunk(model=model, usage=final_usage, latency_seconds=latency,
                        estimated_cost=estimated_cost, retry_count=total_retries, fallback_used=model_index > 0)
                    return
                except LLMTransientError as exc:
                    last_error = exc
                    if emitted: raise
                    if attempt < self.config.max_retries:
                        total_retries += 1
                        get_observability().count("retry_count",1,provider=self.provider.name,model=model)
                        await self.sleep(self.config.retry_base_seconds * (2 ** attempt))
                    else: break
        if last_error: raise last_error
