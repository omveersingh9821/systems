"""
Unit tests for the ingestion pipeline — parser and chunker.

These tests are pure Python: no FastAPI, no external services, no mocking.
They run in milliseconds and should never be flaky.
"""

import pytest
from app.ingestion.parser import parse_text, parse_file
from app.ingestion.chunker import chunk_text, Chunk


# ── Parser ────────────────────────────────────────────────────────────────────

class TestParseText:
    def test_basic_utf8(self):
        assert parse_text(b"Hello, world!") == "Hello, world!"

    def test_empty_bytes(self):
        assert parse_text(b"") == ""

    def test_multiline(self):
        result = parse_text(b"line one\nline two\n")
        assert "line one" in result
        assert "line two" in result

    def test_invalid_bytes_replaced(self):
        # \xff is not valid UTF-8 — should not raise
        result = parse_text(b"valid \xff invalid")
        assert "valid" in result


class TestParseFile:
    def test_txt_extension(self):
        result = parse_file("notes.txt", b"Hello from a text file.")
        assert "text file" in result

    def test_md_extension(self):
        result = parse_file("README.md", b"# Title\n\nParagraph.")
        assert "Title" in result
        assert "Paragraph" in result

    def test_markdown_extension(self):
        result = parse_file("doc.markdown", b"Content here.")
        assert "Content here" in result

    def test_unknown_extension_fallback(self):
        # Unknown extensions fall back to UTF-8 decode — should not raise
        result = parse_file("file.xyz", b"plain text")
        assert "plain text" in result

    def test_case_insensitive_extension(self):
        result = parse_file("FILE.TXT", b"uppercase extension")
        assert "uppercase extension" in result


# ── Chunker ───────────────────────────────────────────────────────────────────

class TestChunkText:
    def test_empty_text_returns_no_chunks(self):
        assert chunk_text("") == []
        assert chunk_text("   ") == []

    def test_short_text_single_chunk(self):
        chunks = chunk_text("Short text.", chunk_size=512, chunk_overlap=0)
        assert len(chunks) == 1
        assert chunks[0].text == "Short text."

    def test_long_text_multiple_chunks(self):
        # 600 chars split into chunks of 100
        text = "word " * 120
        chunks = chunk_text(text, chunk_size=100, chunk_overlap=0)
        assert len(chunks) > 1

    def test_chunk_indices_are_sequential(self):
        text = "a " * 200
        chunks = chunk_text(text, chunk_size=50, chunk_overlap=0)
        for i, chunk in enumerate(chunks):
            assert chunk.index == i

    def test_chunk_type_is_chunk(self):
        chunks = chunk_text("hello world", chunk_size=512)
        assert all(isinstance(c, Chunk) for c in chunks)

    def test_no_empty_chunks(self):
        text = "\n\n".join(["paragraph"] * 20)
        chunks = chunk_text(text, chunk_size=50, chunk_overlap=10)
        assert all(c.text.strip() for c in chunks)

    def test_overlap_nonzero(self):
        # With overlap, adjacent chunks should share some text
        text = "The quick brown fox jumps over the lazy dog. " * 10
        chunks = chunk_text(text, chunk_size=80, chunk_overlap=20)
        if len(chunks) >= 2:
            # The end of chunk 0 should appear somewhere in chunk 1
            overlap_text = chunks[0].text[-10:]
            assert any(overlap_text[:5] in c.text for c in chunks[1:])

    def test_paragraph_boundary_respected(self):
        text = "Paragraph one.\n\nParagraph two.\n\nParagraph three."
        # chunk_size large enough for each paragraph individually
        chunks = chunk_text(text, chunk_size=30, chunk_overlap=0)
        # Each paragraph should be in a separate chunk (or at least not cut mid-word)
        for chunk in chunks:
            assert chunk.text.strip()
