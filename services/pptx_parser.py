"""
PPTX Document Parser Module.
Responsible for extracting text slide-by-slide from Microsoft PowerPoint (.pptx) files using python-pptx.
"""
from pathlib import Path
from typing import Dict, Any, List, Tuple


def parse_pptx(file_path: Path | str) -> Tuple[List[Dict[str, Any]], int, Dict[str, Any]]:
    """
    Extract text slide-by-slide from a PPTX file. Includes text inside shapes, text boxes, and tables.

    Args:
        file_path: Path to the PPTX file.

    Returns:
        Tuple of (slides, slide_count, metadata):
        - slides: List of dicts [{"slide": 1, "text": "..."}]
        - slide_count: Total number of slides
        - metadata: Detailed document metadata dictionary

    Raises:
        ValueError: If file is corrupted, invalid, or empty.
        ImportError: If python-pptx is not installed.
        FileNotFoundError: If file does not exist.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    try:
        from pptx import Presentation
    except ImportError as e:
        raise ImportError("Missing parser dependency: python-pptx is not installed.") from e

    try:
        prs = Presentation(str(file_path))
    except Exception as e:
        raise ValueError(f"Corrupted or invalid PPTX presentation: {str(e)}") from e

    slide_count = len(prs.slides)
    if slide_count == 0:
        raise ValueError("PPTX presentation contains no slides.")

    slides = []
    total_text_length = 0

    for slide_num, slide in enumerate(prs.slides, start=1):
        slide_text_parts = []

        for shape in slide.shapes:
            # Handle text boxes and text frame shapes
            if shape.has_text_frame:
                for paragraph in shape.text_frame.paragraphs:
                    p_text = paragraph.text.strip()
                    if p_text:
                        slide_text_parts.append(p_text)

            # Handle tables inside slides
            if shape.has_table:
                for row in shape.table.rows:
                    row_text = [cell.text.strip() for cell in row.cells if cell.text and cell.text.strip()]
                    if row_text:
                        slide_text_parts.append(" | ".join(row_text))

        combined_slide_text = "\n".join(slide_text_parts).strip()
        total_text_length += len(combined_slide_text)

        slides.append({
            "slide": slide_num,
            "page": slide_num,  # Map slide to page as well for compatibility
            "text": combined_slide_text
        })

    if total_text_length == 0:
        raise ValueError("Empty document: No text could be extracted from PPTX presentation.")

    metadata = {
        "page_count": slide_count,
        "slide_count": slide_count,
        "character_count": total_text_length
    }

    return slides, slide_count, metadata
