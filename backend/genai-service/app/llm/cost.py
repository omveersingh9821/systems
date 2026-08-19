from typing import Protocol

class CostCalculator(Protocol):
    def estimate(self, model: str, input_tokens: int, output_tokens: int) -> float | None: ...

class LiteLLMCostCalculator:
    """Centralized best-effort estimate using LiteLLM's maintained price catalog."""
    def estimate(self, model: str, input_tokens: int, output_tokens: int) -> float | None:
        try:
            from litellm import cost_per_token
            input_cost, output_cost = cost_per_token(model=model, prompt_tokens=input_tokens, completion_tokens=output_tokens)
            return float(input_cost + output_cost)
        except Exception:
            return None
