from dataclasses import dataclass
from app.llm.config import LLMConfig

@dataclass(frozen=True)
class ModelRoute:
    primary: str
    fallback: str | None = None

class ModelRouter:
    """Simple routing seam; task/tenant/cost routing can be added later."""
    def __init__(self, config: LLMConfig): self.config = config
    def route(self, *, task: str | None = None, tenant_id: str | None = None) -> ModelRoute:
        return ModelRoute(self.config.model, self.config.fallback_model)
