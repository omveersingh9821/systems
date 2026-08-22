"""Safe context passed through tool execution boundaries."""

from pydantic import BaseModel, Field


class ToolExecutionContext(BaseModel):
    user_id: str
    execution_id: str
    permissions: set[str] = Field(default_factory=set)
    authorization_required: bool = False

    def can_execute(self, required_permission: str | None) -> bool:
        return not self.authorization_required or required_permission is None or required_permission in self.permissions
