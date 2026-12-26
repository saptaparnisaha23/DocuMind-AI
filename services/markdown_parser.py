"""
Markdown Document Parser Module.
Responsible for extracting text from Markdown (.md) files while preserving structural elements.
"""
from pathlib import Path
from typing import Dict, Any, List, Tuple


def parse_markdown(file_path: Path | str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any]]:
    """
    Read raw Markdown text from an .md file, maintaining headings and lists.

    Args:
        file_path: Path to the Markdown file.

    Returns:
        Tuple of (pages, page_count, metadata):
        - pages: List of dicts [{"page": 1, "text": "..."}]
        - page_count: Total logical pages (1 for markdown)
        - metadata: Detailed document metadata dictionary

    Raises:
        ValueError: If file is empty or cannot be read.
        FileNotFoundError: If file does not exist.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    text = ""
    try:
        text = file_path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        try:
            text = file_path.read_text(encoding="utf-8", errors="replace")
        except Exception as e:
            raise ValueError(f"Encoding error while reading Markdown file: {str(e)}") from e
    except Exception as e:
        raise ValueError(f"Failed to read Markdown file: {str(e)}") from e

    cleaned_text = text.strip()
    if not cleaned_text:
        raise ValueError("Empty document: Markdown file contains no text.")

    pages = [{"page": 1, "text": cleaned_text}]
    metadata = {
        "page_count": 1,
        "slide_count": 0,
        "character_count": len(cleaned_text),
        "line_count": len(cleaned_text.splitlines())
    }

    return pages, 1, metadata
