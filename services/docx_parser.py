"""
DOCX Document Parser Module.
Responsible for extracting text from Microsoft Word (.docx) files using python-docx.
"""
from pathlib import Path
from typing import Dict, Any, List, Tuple


def parse_docx(file_path: Path | str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any]]:
    """
    Extract text maintaining reading order from a DOCX document.

    Args:
        file_path: Path to the DOCX file.

    Returns:
        Tuple of (pages, page_count, metadata):
        - pages: List of dicts [{"page": 1, "text": "..."}]
        - page_count: Total number of logical pages (1 for docx)
        - metadata: Detailed document metadata dictionary

    Raises:
        ValueError: If file is corrupted, invalid, or empty.
        ImportError: If python-docx is not installed.
        FileNotFoundError: If file does not exist.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        import docx
    except ImportError as e:
        raise ImportError("Missing parser dependency: python-docx is not installed.") from e

    try:
        doc = docx.Document(str(file_path))
    except Exception as e:
        raise ValueError(f"Corrupted or invalid DOCX document: {str(e)}") from e

    text_parts = []

    # Iterate over document elements to maintain reading order for paragraphs and tables
    for element in doc.element.body:
        if element.tag.endswith('p'):
            # Paragraph
            p = docx.text.paragraph.Paragraph(element, doc)
            if p.text and p.text.strip():
                text_parts.append(p.text.strip())
        elif element.tag.endswith('tbl'):
            # Table
            table = docx.table.Table(element, doc)
            for row in table.rows:
                row_text = [cell.text.strip() for cell in row.cells if cell.text and cell.text.strip()]
                if row_text:
                    text_parts.append(" | ".join(row_text))

    full_text = "\n\n".join(text_parts).strip()

    if not full_text:
        raise ValueError("Empty document: No text could be extracted from DOCX.")

    pages = [{"page": 1, "text": full_text}]
    metadata = {
        "page_count": 1,
        "slide_count": 0,
        "character_count": len(full_text),
        "paragraph_count": len(text_parts)
    }

    return pages, 1, metadata
