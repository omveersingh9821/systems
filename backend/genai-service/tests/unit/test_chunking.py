"""Pure unit tests for token-aware fixed-size chunking."""

import pytest
from pydantic import ValidationError

from app.chunking.schemas import ChunkingConfig
from app.chunking.strategies.fixed_size import FixedSizeChunkingStrategy


class CharacterTokenizer:
    """Deterministic test tokenizer; production uses replaceable tiktoken."""
    def encode(self, text): return [ord(char) for char in text]
    def decode(self, tokens): return "".join(chr(token) for token in tokens)


@pytest.fixture
def strategy(): return FixedSizeChunkingStrategy(CharacterTokenizer())


def test_empty_text(strategy): assert strategy.chunk("", ChunkingConfig(chunk_size=5, chunk_overlap=1)) == []
def test_whitespace_text(strategy): assert strategy.chunk("   ", ChunkingConfig(chunk_size=5, chunk_overlap=1)) == []
def test_text_smaller_than_chunk(strategy): assert [c.text for c in strategy.chunk("abc", ChunkingConfig(chunk_size=5, chunk_overlap=1))] == ["abc"]
def test_text_exactly_chunk_size(strategy): assert len(strategy.chunk("abcde", ChunkingConfig(chunk_size=5, chunk_overlap=1))) == 1
def test_large_text_multiple_chunks(strategy): assert [c.text for c in strategy.chunk("abcdefghijk", ChunkingConfig(chunk_size=5, chunk_overlap=1))] == ["abcde", "efghi", "ijk"]
def test_overlap(strategy):
    chunks = strategy.chunk("abcdefghij", ChunkingConfig(chunk_size=5, chunk_overlap=2))
    assert chunks[0].text[-2:] == chunks[1].text[:2]
def test_token_count(strategy): assert strategy.chunk("abcdef", ChunkingConfig(chunk_size=4, chunk_overlap=1))[0].token_count == 4
def test_order_and_offsets(strategy):
    chunks = strategy.chunk("abcdefgh", ChunkingConfig(chunk_size=4, chunk_overlap=1))
    assert [(c.start_offset, c.end_offset) for c in chunks] == [(0, 4), (3, 7), (6, 8)]
def test_metadata_preserved(strategy): assert strategy.chunk("abc", ChunkingConfig(chunk_size=5, chunk_overlap=1), {"filename": "a.txt"})[0].metadata["filename"] == "a.txt"
@pytest.mark.parametrize("size,overlap", [(0, 0), (5, 5), (5, 6), (5, -1)])
def test_invalid_configuration(size, overlap):
    with pytest.raises(ValidationError): ChunkingConfig(chunk_size=size, chunk_overlap=overlap)
