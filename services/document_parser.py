"""
Unified Document Parser System.
Dynamically detects file extensions and delegates parsing to format-specific parser modules.
"""
from pathlib import Path
from typing import Dict, Any

from services.pdf_parser import parse_pdf
from services.docx_parser import parse_docx
from services.pptx_parser import parse_pptx
from services.text_parser import parse_txt
from services.markdown_parser import parse_markdown

SUPPORTED_EXTENSIONS = {
    ".pdf": "PDF Document",
    ".docx": "Microsoft Word Document",
    ".pptx": "Microsoft PowerPoint Presentation",
    ".txt": "Plain Text File",
    ".md": "Markdown Document"
}


def extract_text(file_path: Path | str) -> Dict[str, Any]:
    """
    Extract text and metadata from any supported document format.

    Args:
        file_path: Path to the document.

    Returns:
        Dict containing:
        - "text": Full aggregated plain text extracted
        - "pages": List of dicts [{"page": N, "slide": M (optional), "text": "..."}]
        - "page_count": Number of pages (or 1 for text files)
        - "slide_count": Number of slides (for presentations)
        - "metadata": Combined file and document metadata dict

    Raises:
        ValueError: For unsupported extension, empty document, or parsing failure.
        FileNotFoundError: If the file does not exist.
        ImportError: If required format parser library is not installed.
    """
    file_path = Path(file_path)
    if not file_path.exists():
        raise FileNotFoundError(f"File not found: {file_path}")

    extension = file_path.suffix.lower()
    if extension not in SUPPORTED_EXTENSIONS:
        raise ValueError(
            f"Unsupported file type '{extension}'. Allowed extensions are: {', '.join(SUPPORTED_EXTENSIONS.keys())}"
        )

    file_size = file_path.stat().st_size

    if extension == ".pdf":
        units, unit_count, extra_meta = parse_pdf(file_path)
        page_count = unit_count
        slide_count = 0
    elif extension == ".docx":
        units, unit_count, extra_meta = parse_docx(file_path)
        page_count = unit_count
        slide_count = 0
    elif extension == ".pptx":
        units, unit_count, extra_meta = parse_pptx(file_path)
        page_count = extra_meta.get("page_count", unit_count)
        slide_count = extra_meta.get("slide_count", unit_count)
    elif extension == ".txt":
        units, unit_count, extra_meta = parse_txt(file_path)
        page_count = unit_count
        slide_count = 0
    elif extension == ".md":
        units, unit_count, extra_meta = parse_markdown(file_path)
        page_count = unit_count
        slide_count = 0
    else:
        raise ValueError(f"Unsupported file format extension: {extension}")

    # Combine text from all units
    full_text = "\n\n".join(u["text"] for u in units if u.get("text")).strip()

    metadata = {
        "filename": file_path.name,
        "extension": extension,
        "document_type": SUPPORTED_EXTENSIONS.get(extension, "Document"),
        "file_size": file_size,
        "page_count": page_count,
        "slide_count": slide_count,
        **extra_meta
    }

    return {
        "text": full_text,
        "pages": units,
        "page_count": page_count,
        "slide_count": slide_count,
        "metadata": metadata
    }
