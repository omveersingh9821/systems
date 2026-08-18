"""Token-aware fixed-size sliding-window chunking."""
from __future__ import annotations

from app.chunking.schemas import ChunkingConfig, ChunkResult
from app.chunking.tokenizers import Tokenizer


class FixedSizeChunkingStrategy:
    def __init__(self, tokenizer: Tokenizer):
        self._tokenizer = tokenizer

    def chunk(self, text: str, config: ChunkingConfig, metadata: dict | None = None) -> list[ChunkResult]:
        if not text or not text.strip():
            return []
        tokens = self._tokenizer.encode(text)
        if not tokens:
            return []
        stride = config.chunk_size - config.chunk_overlap
        results: list[ChunkResult] = []
        for start_token in range(0, len(tokens), stride):
            end_token = min(start_token + config.chunk_size, len(tokens))
            chunk_tokens = tokens[start_token:end_token]
            start_offset = len(self._tokenizer.decode(tokens[:start_token]))
            end_offset = len(self._tokenizer.decode(tokens[:end_token]))
            results.append(ChunkResult(
                text=self._tokenizer.decode(chunk_tokens),
                token_count=len(chunk_tokens),
                start_offset=start_offset,
                end_offset=end_offset,
                metadata=dict(metadata or {}),
            ))
            if end_token == len(tokens):
                break
        return results
