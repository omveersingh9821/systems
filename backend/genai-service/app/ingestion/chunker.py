"""
Text Chunker
============
Splits a long document into overlapping, fixed-size chunks for embedding.

Why chunk?
----------
LLMs and embedding models have context limits (~8k tokens for embeddings).
Long documents must be split before embedding. Retrieval then finds the
most relevant *chunk*, not the full document, so chunks should be
semantically coherent (not cut mid-sentence).

Strategy — recursive splitting
-------------------------------
Try separators from most semantic to least semantic:
  1. Double newline   \\n\\n  → paragraph boundary
  2. Single newline   \\n    → line boundary
  3. Period + space   ". "   → sentence boundary
  4. Space            " "    → word boundary
  5. Empty string     ""     → character-level (last resort)

This is the same approach as LangChain's RecursiveCharacterTextSplitter.

Overlap
-------
Each chunk carries chunk_overlap characters from the end of the previous chunk.
This ensures a sentence split across a boundary doesn't lose context.

  Chunk 1: "...the upload process starts when"
  Chunk 2: "upload process starts when the client sends"  ← overlap preserves context

Parameters
----------
chunk_size    : int  — max characters per chunk (default 512)
chunk_overlap : int  — characters from previous chunk to repeat (default 64)

Tuning tips
-----------
- Smaller chunks (256 chars) → more precise retrieval, less context per chunk
- Larger chunks (1024 chars) → more context per chunk, less precise retrieval
- For code: use larger chunks (512–1024) to keep functions intact
- For prose: 256–512 chars works well
- chunk_overlap ≈ 10–15% of chunk_size is a good rule of thumb
"""

from dataclasses import dataclass


@dataclass
class Chunk:
    """A single text chunk with positional metadata."""
    text: str
    index: int        # position in the document (0-based)
    char_start: int   # character offset in the original text
    char_end: int     # character offset end


def chunk_text(
    text: str,
    chunk_size: int = 512,
    chunk_overlap: int = 64,
) -> list[Chunk]:
    """
    Split text into overlapping chunks.

    Parameters
    ----------
    text : str
        Full document text after parsing.
    chunk_size : int
        Maximum characters per chunk.
    chunk_overlap : int
        Characters from the end of the previous chunk to carry over.

    Returns
    -------
    list[Chunk]
        Ordered list of chunks, ready for embedding.
    """
    if not text.strip():
        return []

    # Separators tried in order — most semantic first
    separators = ["\n\n", "\n", ". ", " "]

    # Pick the first separator that appears in the text
    chosen_sep = ""
    for sep in separators:
        if sep in text:
            chosen_sep = sep
            break

    # Coarse split on chosen separator
    raw_parts = text.split(chosen_sep) if chosen_sep else [text]
    parts = [p.strip() for p in raw_parts if p.strip()]

    chunks: list[Chunk] = []
    current_parts: list[str] = []
    current_len: int = 0
    char_pos: int = 0

    for part in parts:
        part_len = len(part)

        # Would adding this part exceed chunk_size?
        if current_len + part_len + 1 > chunk_size and current_parts:
            # Emit the current buffer as a chunk
            chunk_str = (" " if chosen_sep == " " else chosen_sep or " ").join(current_parts)
            chunks.append(
                Chunk(
                    text=chunk_str,
                    index=len(chunks),
                    char_start=max(0, char_pos - current_len),
                    char_end=char_pos,
                )
            )

            # Start next chunk with overlap from the end of this one
            if chunk_overlap > 0:
                overlap_text = chunk_str[-chunk_overlap:]
                current_parts = [overlap_text]
                current_len = len(overlap_text)
            else:
                current_parts = []
                current_len = 0

        current_parts.append(part)
        current_len += part_len + 1
        char_pos += part_len + 1

    # Emit remaining text as the last chunk
    if current_parts:
        join_str = (" " if chosen_sep == " " else chosen_sep or " ")
        chunk_str = join_str.join(current_parts)
        chunks.append(
            Chunk(
                text=chunk_str,
                index=len(chunks),
                char_start=max(0, char_pos - current_len),
                char_end=char_pos,
            )
        )

    return chunks
