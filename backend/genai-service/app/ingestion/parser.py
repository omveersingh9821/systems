"""
Document Parser
===============
Converts raw file bytes into plain text for downstream chunking.

Supported formats
-----------------
  .txt, .md, .markdown  → UTF-8 decode
  .pdf                  → pypdf text extraction (one page at a time)

Unsupported formats fall back to UTF-8 decode with error replacement.

Design note
-----------
Parsing is intentionally dumb — it extracts text, nothing more.
Chunking, cleaning, and structuring happen in chunker.py and pipeline.py.
This separation makes each stage independently testable and replaceable.
"""


def parse_text(content: bytes, encoding: str = "utf-8") -> str:
    """
    Decode raw bytes as UTF-8 text.

    Parameters
    ----------
    content : bytes
        Raw file bytes.
    encoding : str
        Character encoding. Defaults to UTF-8.
        'errors="replace"' swaps undecodable bytes with the replacement char (U+FFFD)
        so parsing never raises an exception on malformed input.
    """
    return content.decode(encoding, errors="replace")


def parse_pdf(content: bytes) -> str:
    """
    Extract all text from a PDF file.

    Uses pypdf — a pure-Python PDF library with no system dependencies.
    Pages are joined with double newlines so paragraph boundaries are preserved.

    Limitations
    -----------
    - Scanned PDFs (images) return empty strings — pypdf extracts digital text only.
    - Complex multi-column layouts may have text in the wrong order.
    - For scanned PDFs, add an OCR step (e.g. pytesseract) before this function.
    """
    try:
        import io
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(content))
        pages = [page.extract_text() or "" for page in reader.pages]
        return "\n\n".join(p.strip() for p in pages if p.strip())
    except ImportError:
        raise RuntimeError(
            "pypdf is required for PDF parsing. "
            "Install it with: pip install pypdf"
        )


def parse_file(filename: str, content: bytes) -> str:
    """
    Dispatch to the correct parser based on file extension.

    Parameters
    ----------
    filename : str
        Original file name including extension. Extension is case-insensitive.
    content : bytes
        Raw file bytes.

    Returns
    -------
    str
        Extracted plain text, ready for chunking.
    """
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return parse_pdf(content)
    # All text-based formats (txt, md, markdown, rst, etc.)
    return parse_text(content)
