"""SSE serialization independent of provider streaming formats."""
import json

class SSEStreamService:
    @staticmethod
    def event(event_type: str, **payload) -> str:
        return f"data: {json.dumps({'type': event_type, **payload}, separators=(',', ':'))}\n\n"
