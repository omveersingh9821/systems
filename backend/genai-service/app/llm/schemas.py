"""Provider-neutral LLM request and response models."""

from typing import Any, Literal
from pydantic import BaseModel, Field, model_validator


class LLMMessage(BaseModel):
    role: Literal["system", "user", "assistant"]
    content: str = Field(min_length=1)


class TokenUsage(BaseModel):
    input_tokens: int | None = Field(default=None, ge=0)
    output_tokens: int | None = Field(default=None, ge=0)
    total_tokens: int | None = Field(default=None, ge=0)

    @model_validator(mode="after")
    def derive_total_when_possible(self):
        if self.total_tokens is None and self.input_tokens is not None and self.output_tokens is not None:
            self.total_tokens = self.input_tokens + self.output_tokens
        return self


class LLMResponse(BaseModel):
    content: str
    model: str = Field(min_length=1)
    usage: TokenUsage | None = None
    finish_reason: str | None = None
    latency_seconds: float | None = Field(default=None, ge=0)
    estimated_cost: float | None = Field(default=None, ge=0)
    retry_count: int = Field(default=0, ge=0)
    fallback_used: bool = False


class LLMStreamChunk(BaseModel):
    content: str = ""
    finish_reason: str | None = None
    usage: TokenUsage | None = None
    model: str | None = None
    latency_seconds: float | None = None
    estimated_cost: float | None = None
    retry_count: int = 0
    fallback_used: bool = False


class StructuredLLMResponse(BaseModel):
    data: dict[str, Any]
    metadata: LLMResponse
