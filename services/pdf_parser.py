"""
PDF Document Parser Module.
Responsible for extracting text from PDF files using PyMuPDF (fitz).
"""
from pathlib import Path
from typing import Dict, Any, List, Tuple


def parse_pdf(file_path: Path | str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any]]:
    """
    Extract text page-by-page from a PDF file.

    Args:
        file_path: Path to the PDF file.

    Returns:
        Tuple of (pages, page_count, metadata):
        - pages: List of dicts [{"page": 1, "text": "..."}]
        - page_count: Total number of pages
        - metadata: Detailed document metadata dictionary

    Raises:
        ValueError: If PDF is encrypted, corrupted, or empty.
        FileNotFoundError: If file does not exist.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        import fitz  # PyMuPDF
    except ImportError as e:
        raise ImportError("PyMuPDF dependency missing. Please install pymupdf.") from e

    try:
        document = fitz.open(str(file_path))
    except Exception as e:
        raise ValueError(f"Corrupted or invalid PDF document: {str(e)}") from e

    try:
        if document.is_encrypted:
            raise ValueError("Password-protected PDF files are not supported.")

        page_count = len(document)
        if page_count == 0:
            raise ValueError("PDF document contains no pages.")

        pages = []
        total_text_length = 0

        for page_num, page in enumerate(document, start=1):
            page_text = page.get_text() or ""
            total_text_length += len(page_text.strip())
            pages.append({
                "page": page_num,
                "text": page_text
            })

        if total_text_length == 0:
            raise ValueError("Empty document: No text could be extracted from PDF.")

        metadata = {
            "page_count": page_count,
            "slide_count": 0,
            "character_count": total_text_length,
        }

        return pages, page_count, metadata
    finally:
        document.close()
