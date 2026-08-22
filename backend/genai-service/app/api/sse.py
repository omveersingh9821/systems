"""Small transport adapter for normalized agent events."""

import json
from typing import Any


def format_sse(event_type: str, payload: dict[str, Any]) -> str:
    return f"event: {event_type.lower()}\ndata: {json.dumps(payload, default=str, separators=(',', ':'))}\n\n"
