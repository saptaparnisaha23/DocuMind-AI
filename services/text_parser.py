"""
TXT Document Parser Module.
Responsible for extracting raw text from plain text (.txt) files.
"""
from pathlib import Path
from typing import Dict, Any, List, Tuple


def parse_txt(file_path: Path | str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any]]:
    """
    Read plain text from a TXT file using UTF-8 with encoding error handling.

    Args:
        file_path: Path to the TXT file.

    Returns:
        Tuple of (pages, page_count, metadata):
        - pages: List of dicts [{"page": 1, "text": "..."}]
        - page_count: Total logical pages (1 for txt)
        - metadata: Detailed document metadata dictionary

    Raises:
        ValueError: If file is empty or cannot be read.
        FileNotFoundError: If file does not exist.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    text = ""
    # Try reading with utf-8, fallback to utf-8 with replacement for invalid characters
    try:
        text = file_path.read_text(encoding="utf-8")
    except UnicodeDecodeError:
        try:
            text = file_path.read_text(encoding="utf-8", errors="replace")
        except Exception as e:
            raise ValueError(f"Encoding error while reading TXT file: {str(e)}") from e
    except Exception as e:
        raise ValueError(f"Failed to read TXT file: {str(e)}") from e

    cleaned_text = text.strip()
    if not cleaned_text:
        raise ValueError("Empty document: TXT file contains no text.")

    pages = [{"page": 1, "text": cleaned_text}]
    metadata = {
        "page_count": 1,
        "slide_count": 0,
        "character_count": len(cleaned_text),
        "line_count": len(cleaned_text.splitlines())
    }

    return pages, 1, metadata
