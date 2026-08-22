"""LiteLLM transport adapter. No prompt or RAG logic belongs here."""

from collections.abc import AsyncIterator
from typing import Any
import litellm
from app.llm.exceptions import (LLMAuthenticationError, LLMInvalidRequestError,
    LLMRateLimitError, LLMResponseError, LLMTimeoutError, LLMTransientError)
from app.llm.schemas import LLMMessage, LLMResponse, LLMStreamChunk, TokenUsage, LLMToolCall
import json


def _value(obj: Any, name: str, default=None):
    return obj.get(name, default) if isinstance(obj, dict) else getattr(obj, name, default)


def _usage(raw: Any) -> TokenUsage | None:
    if raw is None: return None
    prompt = _value(raw, "prompt_tokens")
    completion = _value(raw, "completion_tokens")
    total = _value(raw, "total_tokens")
    if prompt is None and completion is None and total is None: return None
    return TokenUsage(input_tokens=prompt, output_tokens=completion, total_tokens=total)


def _translate(exc: Exception) -> Exception:
    name = type(exc).__name__.lower()
    if "timeout" in name: return LLMTimeoutError()
    if "ratelimit" in name or "rate_limit" in name: return LLMRateLimitError()
    if "authentication" in name or "permission" in name: return LLMAuthenticationError()
    if any(word in name for word in ("badrequest", "invalidrequest", "notfound")): return LLMInvalidRequestError()
    if any(word in name for word in ("serviceunavailable", "internalserver", "apierror", "connection")): return LLMTransientError()
    return LLMResponseError()


class LiteLLMProvider:
    name = "litellm"
    def __init__(self, *, api_base: str = "", api_key: str = ""):
        self._options = {}
        if api_base:
            self._options = {"api_base": api_base.rstrip("/"), "api_key": api_key}

    async def generate(self, messages, model, *, temperature, max_tokens, timeout):
        try:
            raw = await litellm.acompletion(model=model, messages=[m.model_dump(exclude_none=True) for m in messages],
                temperature=temperature, max_tokens=max_tokens, timeout=timeout, **self._options)
            choice = _value(raw, "choices", [])[0]
            message = _value(choice, "message")
            content = _value(message, "content")
            if not isinstance(content, str): raise LLMResponseError()
            return LLMResponse(content=content, model=_value(raw, "model", model) or model,
                usage=_usage(_value(raw, "usage")), finish_reason=_value(choice, "finish_reason"))
        except LLMResponseError: raise
        except Exception as exc: raise _translate(exc) from exc

    async def generate_with_tools(self, messages, model, *, tools, temperature, max_tokens, timeout):
        """Invoke native provider tool calling and return provider-neutral calls."""
        try:
            raw = await litellm.acompletion(
                model=model,
                messages=[m.model_dump(exclude_none=True) for m in messages],
                tools=tools,
                tool_choice="auto",
                temperature=temperature,
                max_tokens=max_tokens,
                timeout=timeout,
                **self._options,
            )
            choice = _value(raw, "choices", [])[0]
            message = _value(choice, "message")
            calls = []
            for item in _value(message, "tool_calls", []) or []:
                function = _value(item, "function", {})
                arguments = _value(function, "arguments", "{}")
                try:
                    parsed = json.loads(arguments) if isinstance(arguments, str) else arguments
                except (TypeError, json.JSONDecodeError) as exc:
                    raise LLMResponseError("Malformed tool arguments") from exc
                if not isinstance(parsed, dict):
                    raise LLMResponseError("Malformed tool arguments")
                calls.append(LLMToolCall(id=_value(item, "id", ""), name=_value(function, "name", ""), arguments=parsed))
            content = _value(message, "content", "") or ""
            if not content and not calls:
                raise LLMResponseError()
            return LLMResponse(content=content, tool_calls=calls, model=_value(raw, "model", model) or model,
                usage=_usage(_value(raw, "usage")), finish_reason=_value(choice, "finish_reason"))
        except LLMResponseError:
            raise
        except Exception as exc:
            raise _translate(exc) from exc

    async def generate_stream(self, messages, model, *, temperature, max_tokens, timeout, tools=None) -> AsyncIterator[LLMStreamChunk]:
        try:
            stream = await litellm.acompletion(model=model, messages=[m.model_dump(exclude_none=True) for m in messages],
                temperature=temperature, max_tokens=max_tokens, timeout=timeout, stream=True,
                stream_options={"include_usage": True}, **({"tools": tools, "tool_choice": "auto"} if tools else {}), **self._options)
            tool_buffers: dict[int, dict[str, str]] = {}
            async for raw in stream:
                choices = _value(raw, "choices", [])
                choice = choices[0] if choices else None
                delta = _value(choice, "delta") if choice else None
                content = _value(delta, "content", "") or ""
                for index, tool_call in enumerate(_value(delta, "tool_calls", []) or []):
                    function = _value(tool_call, "function", {})
                    entry = tool_buffers.setdefault(index, {"id": "", "name": "", "arguments": ""})
                    entry["id"] += _value(tool_call, "id", "") or ""
                    entry["name"] += _value(function, "name", "") or ""
                    entry["arguments"] += _value(function, "arguments", "") or ""
                yield LLMStreamChunk(content=content, finish_reason=_value(choice, "finish_reason") if choice else None,
                    usage=_usage(_value(raw, "usage")), model=_value(raw, "model", model))
            if tool_buffers:
                calls = []
                for entry in tool_buffers.values():
                    try:
                        arguments = json.loads(entry["arguments"] or "{}")
                    except (TypeError, json.JSONDecodeError) as exc:
                        raise LLMResponseError("Malformed tool arguments") from exc
                    if not isinstance(arguments, dict):
                        raise LLMResponseError("Malformed tool arguments")
                    calls.append(LLMToolCall(id=entry["id"], name=entry["name"], arguments=arguments))
                yield LLMStreamChunk(model=model, tool_calls=calls)
        except Exception as exc:
            if isinstance(exc, LLMResponseError): raise
            raise _translate(exc) from exc
