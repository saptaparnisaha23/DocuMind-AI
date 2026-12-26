from pathlib import Path
import shutil
import time
from typing import Annotated

from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import FileResponse
from pydantic import WithJsonSchema


from app.ingest import ingest_document, ingest_pdf
from app.embed import delete_document, reset_collection
from app.database import delete_document_metadata, get_connection
from services.document_parser import SUPPORTED_EXTENSIONS

router = APIRouter(
    prefix="",
    tags=["Documents"]
)

PROJECT_ROOT = Path(__file__).resolve().parent.parent
UPLOAD_FOLDER = PROJECT_ROOT / "uploads"
UPLOAD_FOLDER.mkdir(exist_ok=True)

# Force Swagger to show file picker
UploadFileBinary = Annotated[
    UploadFile,
    WithJsonSchema({"type": "string", "format": "binary"})
]


@router.post("/upload")
async def upload_documents(
    files: Annotated[list[UploadFileBinary], File()]
):
    """
    Upload one or more documents (.pdf, .docx, .pptx, .txt, .md).
    """
    if not files:
        raise HTTPException(status_code=400, detail="No files provided for upload.")

    uploaded = []

    for file in files:
        filename = file.filename or ""
        ext = Path(filename).suffix.lower()

        if ext not in SUPPORTED_EXTENSIONS:
            allowed = ", ".join(SUPPORTED_EXTENSIONS.keys())
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file type for '{filename}'. Allowed extensions: {allowed}"
            )

        save_path = UPLOAD_FOLDER / filename
        start_time = time.time()

        try:
            with open(save_path, "wb") as buffer:
                shutil.copyfileobj(file.file, buffer)

            result = ingest_document(save_path)
            processing_time = round(time.time() - start_time, 3)

            # Ensure expected metadata fields are present in response
            result["processing_time"] = f"{processing_time} sec"
            result["document_type"] = result.get("document_type") or SUPPORTED_EXTENSIONS.get(ext, "Document")
            result["page_count"] = result.get("page_count", result.get("pages", 1))
            result["chunk_count"] = result.get("chunks", 0)
            result["status"] = "success"

            uploaded.append(result)

        except (ValueError, FileNotFoundError, ImportError) as err:
            # Cleanup saved file if parsing failed
            if save_path.exists():
                save_path.unlink()
            raise HTTPException(
                status_code=400,
                detail=f"Failed to process '{filename}': {str(err)}"
            )
        except Exception as err:
            if save_path.exists():
                save_path.unlink()
            raise HTTPException(
                status_code=400,
                detail=f"An unexpected error occurred while processing '{filename}': {str(err)}"
            )

    return {
        "success": True,
        "message": f"{len(uploaded)} document(s) uploaded successfully.",
        "documents": uploaded
    }


@router.get("/documents/{filename}/file")
def get_document_file(filename: str):
    """
    Stream or download an uploaded document file for preview in the interactive viewer.
    """
    from urllib.parse import unquote
    unquoted = unquote(filename)
    file_path = UPLOAD_FOLDER / unquoted

    if not file_path.exists():
        file_path = UPLOAD_FOLDER / filename

    if not file_path.exists():
        # Try matching filename with spaces or underscores
        candidates = [
            f for f in UPLOAD_FOLDER.iterdir()
            if f.is_file() and (
                f.name.lower() == unquoted.lower() or
                f.name.lower() == unquoted.replace('_', ' ').lower() or
                f.name.lower() == unquoted.replace(' ', '_').lower()
            )
        ]
        if candidates:
            file_path = candidates[0]
        else:
            raise HTTPException(
                status_code=404,
                detail=f"Document file '{filename}' not found."
            )

    ext = file_path.suffix.lower()
    media_types = {
        ".pdf": "application/pdf",
        ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
        ".txt": "text/plain; charset=utf-8",
        ".md": "text/markdown; charset=utf-8",
    }
    media_type = media_types.get(ext, "application/octet-stream")

    return FileResponse(
        path=file_path,
        media_type=media_type,
        headers={
            "Content-Disposition": f'inline; filename="{file_path.name}"',
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "*",
        }
    )


@router.get("/documents")
def list_documents():

    """
    List all uploaded documents (.pdf, .docx, .pptx, .txt, .md).
    """
    doc_files = [
        file for file in UPLOAD_FOLDER.iterdir()
        if file.is_file() and file.suffix.lower() in SUPPORTED_EXTENSIONS
    ]
    doc_files.sort(key=lambda x: x.stat().st_mtime, reverse=True)
    documents = [file.name for file in doc_files]
    storage_bytes = sum(file.stat().st_size for file in doc_files)

    total_pages = 0
    total_chunks = 0
    try:
        from app.database import get_connection
        conn = get_connection()
        rows = conn.execute(
            "SELECT filename, page_count, slide_count, chunks FROM documents"
        ).fetchall()
        conn.close()
        meta_by_name = {r["filename"]: r for r in rows}
        for name in documents:
            r = meta_by_name.get(name)
            if r:
                total_pages += max(int(r["page_count"] or 0), int(r["slide_count"] or 0), 1)
                total_chunks += int(r["chunks"] or 0)
            else:
                total_pages += 1
    except Exception:
        total_pages = len(documents)

    if total_chunks == 0 and documents:
        try:
            from app.embed import get_chroma_collection
            total_chunks = get_chroma_collection().count()
        except Exception:
            pass

    return {
        "success": True,
        "count": len(documents),
        "documents": documents,
        "stats": {
            "files": len(documents),
            "pages": total_pages,
            "chunks": total_chunks,
            "storage_bytes": storage_bytes,
            "storage_mb": round(storage_bytes / (1024 * 1024), 2),
        },
    }


@router.delete("/documents/{filename}")
def delete_document_route(filename: str):
    """
    Delete a document from uploads and ChromaDB.
    """
    file_path = UPLOAD_FOLDER / filename

    if not file_path.exists():
        raise HTTPException(
            status_code=404,
            detail="Document not found."
        )

    # Delete file
    file_path.unlink()

    # Delete embeddings from ChromaDB
    delete_document(filename)

    # Delete document metadata from SQLite
    delete_document_metadata(filename)

    return {
        "success": True,
        "message": f"{filename} deleted successfully."
    }


@router.delete("/documents")
def delete_all_documents_route():
    """
    Delete all documents from uploads, ChromaDB, and SQLite metadata.
    """
    removed_count = 0
    if UPLOAD_FOLDER.exists():
        for file_path in UPLOAD_FOLDER.iterdir():
            if file_path.is_file() and not file_path.name.startswith("."):
                file_path.unlink()
                removed_count += 1

    reset_collection()

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute("DELETE FROM documents")
    cursor.execute("DELETE FROM collection_documents")
    conn.commit()
    conn.close()

    return {
        "success": True,
        "removed": removed_count,
        "message": "All documents deleted successfully."
    }
