class ContextBuilder:
    def build(self, chunks: list[dict]) -> str:
        return "\n\n---\n\n".join(
            f"[{index}] Source: {chunk.get('filename', 'unknown')} (relevance: {chunk.get('score', 0.0):.2f})\n{chunk.get('text', '')}"
            for index, chunk in enumerate(chunks, 1)
        )
