from dataclasses import dataclass, field
from typing import Any

TelemetryValue = str | bool | int | float | list[str] | list[int] | list[float]

@dataclass
class SpanData:
    name: str
    kind: str = "span"
    attributes: dict[str, TelemetryValue] = field(default_factory=dict)
    model: str | None = None
    content: dict[str, Any] | None = None
