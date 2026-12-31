from pathlib import Path
import hashlib
import uuid
import fitz

from app.embed import chunk_text, store_chunks_batch, reset_collection, delete_document
from app.database import add_document
from app.rag_config import DEFAULT_RAG_CONFIG
from services.document_parser import extract_text

PROJECT_ROOT = Path(__file__).resolve().parent.parent
# Default folder containing documents
DATA_FOLDER = PROJECT_ROOT / "data"
PDF_FOLDER = DATA_FOLDER / "pdfs"


def extract_pdf_text(pdf_path):
    """
    Extract text from each page of a PDF.
    Preserved for backward compatibility.
    """
    document = fitz.open(pdf_path)
    pages = []

    for page_number, page in enumerate(document, start=1):
        page_text = page.get_text()
        pages.append({
            "page": page_number,
            "text": page_text
        })

    document.close()
    return pages


def ingest_document(file_path, reset_db=False, storage_key=None, user_id="public"):
    """
    Ingest any supported document (.pdf, .docx, .pptx, .txt, .md) into ChromaDB and SQLite metadata store.

    Args:
        file_path: Path to the document
        reset_db: True to clear vector database before ingesting

    Returns:
        Dictionary containing ingestion statistics and document metadata.
    """
    file_path = Path(file_path)

    if not file_path.exists():
        raise FileNotFoundError(f"{file_path} not found.")

    if reset_db:
        print("Resetting vector database...")
        reset_collection()

    print(f"\nProcessing document: {file_path.name}")

    # Extract text and metadata using the modular parser system
    extracted = extract_text(file_path)
    pages_or_slides = extracted["pages"]
    metadata = extracted["metadata"]
    ext = metadata["extension"]
    doc_id = f"doc_{uuid.uuid4().hex[:10]}"

    total_characters = 0
    total_chunks = 0
    all_chunk_items = []

    for item in pages_or_slides:
        item_text = item["text"]
        page_num = item.get("page", 1)
        slide_num = item.get("slide")
        slide_val = slide_num if slide_num is not None else 0

        if not item_text.strip():
            continue

        total_characters += len(item_text)

        # Chunk text using configured chunk size & overlap
        chunks = chunk_text(
            item_text,
            max_chunk_size=DEFAULT_RAG_CONFIG.chunk_size,
            overlap_size=DEFAULT_RAG_CONFIG.chunk_overlap,
        )
        if not chunks:
            continue

        total_chunks += len(chunks)

        for idx, c in enumerate(chunks, start=1):
            if isinstance(c, dict):
                text_str = c.get("text", "")
                chunk_idx = c.get("chunk", idx)
                start_char = c.get("start_char", 0)
                end_char = c.get("end_char", len(text_str))
                section_h = c.get("section_heading", "")
            else:
                text_str = str(c)
                chunk_idx = idx
                start_char = 0
                end_char = len(text_str)
                section_h = ""

            if text_str.strip():
                all_chunk_items.append({
                    "text": text_str,
                    "page": page_num if page_num is not None else 1,
                    "slide": slide_val,
                    "chunk": chunk_idx,
                    "start_char": start_char,
                    "end_char": end_char,
                    "section_heading": section_h,
                })

    # Compute SHA-256 content hash for duplicate detection
    content_hash = hashlib.sha256(file_path.read_bytes()).hexdigest()

    if all_chunk_items:
        # Remove any prior vectors for this filename so re-uploads never mix old & new content
        try:
            delete_document(file_path.name)
        except Exception:
            pass
        try:
            store_chunks_batch(
                chunk_items=all_chunk_items,
                source_name=file_path.name,
                document_id=doc_id,
                extension=ext,
            )
        except Exception as err:
            add_document(
                filename=file_path.name,
                chunks=0,
                extension=ext,
                file_size=metadata.get("file_size", 0),
                page_count=metadata.get("page_count", 1),
                slide_count=metadata.get("slide_count", 0),
                document_id=doc_id,
                storage_key=storage_key,
                indexing_status="failed",
                error_message=str(err)[:300],
                user_id=user_id or "public",
                content_hash=content_hash,
            )
            raise

    # Persist document metadata in SQLite database
    add_document(
        filename=file_path.name,
        chunks=total_chunks,
        extension=ext,
        file_size=metadata.get("file_size", 0),
        page_count=metadata.get("page_count", 1),
        slide_count=metadata.get("slide_count", 0),
        document_id=doc_id,
        storage_key=storage_key,
        indexing_status="completed",
        user_id=user_id or "public",
        content_hash=content_hash,
    )

    print("===================================")
    print(f"Document: {file_path.name}")
    print(f"Extension: {ext}")
    print(f"Pages: {metadata.get('page_count', 1)}")
    print(f"Slides: {metadata.get('slide_count', 0)}")
    print(f"Characters: {total_characters}")
    print(f"Chunks: {total_chunks}")
    print("===================================")

    return {
        "filename": file_path.name,
        "document_id": doc_id,
        "storage_key": storage_key,
        "indexing_status": "completed",
        "extension": ext,
        "document_type": metadata.get("document_type", "Document"),
        "pages": metadata.get("page_count", 1),
        "page_count": metadata.get("page_count", 1),
        "slide_count": metadata.get("slide_count", 0),
        "characters": total_characters,
        "chunks": total_chunks,
        "chunk_count": total_chunks,
        "status": "success"
    }


def ingest_pdf(pdf_path, reset_db=False):
    """
    Ingest a single PDF into ChromaDB.
    Wrapper around ingest_document for backward compatibility.
    """
    return ingest_document(pdf_path, reset_db=reset_db)


def ingest_all_documents(reset_db=True):
    """
    Ingest all supported documents inside data/.
    """
    supported_exts = {".pdf", ".docx", ".pptx", ".txt", ".md"}
    all_files = [f for f in DATA_FOLDER.glob("*.*") if f.suffix.lower() in supported_exts]

    if not all_files:
        print("No supported documents found in data/")
        return

    if reset_db:
        reset_collection()

    for doc in all_files:
        try:
            ingest_document(doc)
        except Exception as e:
            print(f"Skipping empty/invalid document '{doc.name}': {e}")


def main():
    ingest_all_documents(reset_db=True)


if __name__ == "__main__":
    main()