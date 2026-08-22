from typing import Any, Protocol
from pydantic import BaseModel


class AgentTool(Protocol):
    name: str
    description: str
    arguments_schema: type[BaseModel]
    required_permission: str | None
    risk_level: str
    approval_policy: str

    async def execute(self, arguments: BaseModel, *, owner_id: str) -> dict[str, Any]: ...

    def definition(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": self.description,
                "parameters": self.arguments_schema.model_json_schema(),
            },
        }
