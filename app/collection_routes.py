"""
FastAPI routes for DocuMind-AI Workspaces & Collections.
Provides persistent CRUD, many-to-many document associations, direct upload into
collections, real document/chunk/storage insights, and collection-scoped chat history.
"""
import json
import shutil
import uuid
from pathlib import Path
from typing import List

from fastapi import APIRouter, File, Header, HTTPException, UploadFile
from pydantic import BaseModel

from app.database import get_connection
from app.ingest import ingest_document
from app.security_guard import resolve_request_user_id
from app.storage import UPLOADS_DIR, save_uploaded_file
from services.document_parser import SUPPORTED_EXTENSIONS

UPLOAD_FOLDER = UPLOADS_DIR

router = APIRouter(prefix="/collections", tags=["Collections"])


class CollectionCreateRequest(BaseModel):
    name: str
    description: str = ""
    tags: List[str] = []
    document_filenames: List[str] = []


class CollectionUpdateRequest(BaseModel):
    name: str | None = None
    description: str | None = None
    tags: List[str] | None = None


class CollectionDocumentsRequest(BaseModel):
    filenames: List[str]


class CollectionSessionCreateRequest(BaseModel):
    session_id: str | None = None
    title: str | None = None


class CollectionSessionUpdateRequest(BaseModel):
    title: str


def _parse_tags(raw: str | None) -> list[str]:
    if not raw:
        return []
    try:
        val = json.loads(raw)
        if isinstance(val, list):
            return [str(t).strip() for t in val if str(t).strip()]
    except Exception:
        pass
    return []


def _normalize_tags(tags: List[str]) -> list[str]:
    seen = set()
    cleaned = []
    for t in tags:
        s = t.strip()
        if s and s.lower() not in seen:
            seen.add(s.lower())
            cleaned.append(s)
    return cleaned


def _compute_collection_stats(cursor, collection_id: str) -> dict:
    rows = cursor.execute(
        """
        SELECT d.filename, d.extension, d.file_size, d.page_count, d.slide_count, d.chunks, d.uploaded_at
        FROM collection_documents cd
        LEFT JOIN documents d ON d.filename = cd.document_filename
        WHERE cd.collection_id = ?
        ORDER BY cd.added_at DESC
        """,
        (collection_id,),
    ).fetchall()

    doc_count = len(rows)
    total_pages = 0
    total_chunks = 0
    total_size_bytes = 0
    indexed_count = 0
    processing_count = 0
    failed_count = 0

    for r in rows:
        chunks = int(r["chunks"] or 0)
        pages = int(r["page_count"] or 0) or int(r["slide_count"] or 0)
        size = int(r["file_size"] or 0)
        total_pages += pages
        total_chunks += chunks
        total_size_bytes += size
        if r["filename"] is None:
            failed_count += 1
        elif chunks > 0:
            indexed_count += 1
        else:
            processing_count += 1

    last_chat_row = cursor.execute(
        "SELECT MAX(updated_at) AS last_chat FROM collection_sessions WHERE collection_id = ?",
        (collection_id,),
    ).fetchone()

    return {
        "doc_count": doc_count,
        "total_pages": total_pages,
        "total_chunks": total_chunks,
        "total_size_bytes": total_size_bytes,
        "indexed_count": indexed_count,
        "processing_count": processing_count,
        "failed_count": failed_count,
        "last_chat_at": last_chat_row["last_chat"] if last_chat_row else None,
    }


@router.get("")
def list_collections():
    conn = get_connection()
    cursor = conn.cursor()
    rows = cursor.execute(
        "SELECT id, name, description, tags, created_at, updated_at FROM collections ORDER BY updated_at DESC"
    ).fetchall()

    items = []
    unique_docs = set()
    total_pages_sum = 0
    latest_updated = None

    for row in rows:
        cid = row["id"]
        stats = _compute_collection_stats(cursor, cid)
        doc_rows = cursor.execute(
            "SELECT document_filename FROM collection_documents WHERE collection_id = ?",
            (cid,),
        ).fetchall()
        doc_names = [dr["document_filename"] for dr in doc_rows]
        unique_docs.update(doc_names)
        total_pages_sum += stats["total_pages"]
        if latest_updated is None or (row["updated_at"] and row["updated_at"] > latest_updated):
            latest_updated = row["updated_at"]

        items.append({
            "id": cid,
            "name": row["name"],
            "description": row["description"] or "",
            "tags": _parse_tags(row["tags"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "document_filenames": doc_names,
            **stats,
        })

    conn.close()
    return {
        "success": True,
        "collections": items,
        "summary": {
            "total_collections": len(items),
            "total_documents": len(unique_docs),
            "total_pages": total_pages_sum,
            "latest_updated_at": latest_updated,
        },
    }


@router.post("")
def create_collection(payload: CollectionCreateRequest):
    name = payload.name.strip()
    if len(name) < 2:
        raise HTTPException(status_code=400, detail="Collection name must be at least 2 characters.")

    conn = get_connection()
    cursor = conn.cursor()
    dup = cursor.execute("SELECT id FROM collections WHERE name = ?", (name,)).fetchone()
    if dup:
        conn.close()
        raise HTTPException(status_code=409, detail=f"A collection named '{name}' already exists.")

    cid = f"col_{uuid.uuid4().hex[:10]}"
    tags = _normalize_tags(payload.tags)
    cursor.execute(
        "INSERT INTO collections (id, name, description, tags) VALUES (?, ?, ?, ?)",
        (cid, name, payload.description.strip(), json.dumps(tags)),
    )

    for fn in dict.fromkeys(payload.document_filenames):
        if fn and fn.strip():
            cursor.execute(
                "INSERT OR IGNORE INTO collection_documents (collection_id, document_filename) VALUES (?, ?)",
                (cid, fn.strip()),
            )

    conn.commit()
    stats = _compute_collection_stats(cursor, cid)
    row = cursor.execute(
        "SELECT id, name, description, tags, created_at, updated_at FROM collections WHERE id = ?",
        (cid,),
    ).fetchone()
    conn.close()

    return {
        "success": True,
        "message": f"Collection '{name}' created.",
        "collection": {
            "id": row["id"],
            "name": row["name"],
            "description": row["description"] or "",
            "tags": _parse_tags(row["tags"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            "document_filenames": list(dict.fromkeys(payload.document_filenames)),
            **stats,
        },
    }


@router.get("/{collection_id}")
def get_collection_detail(collection_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute(
        "SELECT id, name, description, tags, created_at, updated_at FROM collections WHERE id = ?",
        (collection_id,),
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    stats = _compute_collection_stats(cursor, collection_id)
    doc_rows = cursor.execute(
        """
        SELECT cd.document_filename, cd.added_at,
               d.extension, d.file_size, d.page_count, d.slide_count, d.chunks, d.document_id, d.uploaded_at
        FROM collection_documents cd
        LEFT JOIN documents d ON d.filename = cd.document_filename
        WHERE cd.collection_id = ?
        ORDER BY cd.added_at DESC
        """,
        (collection_id,),
    ).fetchall()

    documents = []
    for dr in doc_rows:
        fn = dr["document_filename"]
        ext = (dr["extension"] or Path(fn).suffix or "").lstrip(".").upper() or "FILE"
        chunks = int(dr["chunks"] or 0)
        pages = int(dr["page_count"] or 0) or int(dr["slide_count"] or 0)
        status = "Failed" if dr["uploaded_at"] is None and not (UPLOAD_FOLDER / fn).exists() else ("Indexed" if chunks > 0 else "Processing")
        documents.append({
            "filename": fn,
            "extension": ext,
            "file_size": int(dr["file_size"] or 0),
            "pages": pages,
            "chunks": chunks,
            "uploaded_at": dr["uploaded_at"] or dr["added_at"],
            "added_at": dr["added_at"],
            "status": status,
        })

    sess_rows = cursor.execute(
        """
        SELECT cs.session_id,
               COALESCE(NULLIF(cs.title, ''), MIN(cm.title), cs.session_id) AS title,
               cs.created_at,
               COALESCE(MAX(cm.created_at), cs.updated_at) AS last_activity,
               COUNT(cm.id) AS messages
        FROM collection_sessions cs
        LEFT JOIN chat_messages cm ON cm.session_id = cs.session_id
        WHERE cs.collection_id = ?
        GROUP BY cs.session_id
        ORDER BY last_activity DESC
        """,
        (collection_id,),
    ).fetchall()

    sessions = [
        {
            "session_id": sr["session_id"],
            "title": sr["title"],
            "messages": int(sr["messages"] or 0),
            "created_at": sr["created_at"],
            "last_activity": sr["last_activity"],
        }
        for sr in sess_rows
    ]

    conn.close()
    return {
        "success": True,
        "collection": {
            "id": row["id"],
            "name": row["name"],
            "description": row["description"] or "",
            "tags": _parse_tags(row["tags"]),
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
            **stats,
        },
        "documents": documents,
        "sessions": sessions,
    }


@router.patch("/{collection_id}")
def update_collection(collection_id: str, payload: CollectionUpdateRequest):
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute("SELECT id, name FROM collections WHERE id = ?", (collection_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    if payload.name is not None:
        new_name = payload.name.strip()
        if len(new_name) < 2:
            conn.close()
            raise HTTPException(status_code=400, detail="Collection name must be at least 2 characters.")
        dup = cursor.execute(
            "SELECT id FROM collections WHERE name = ? AND id != ?",
            (new_name, collection_id),
        ).fetchone()
        if dup:
            conn.close()
            raise HTTPException(status_code=409, detail=f"A collection named '{new_name}' already exists.")
        cursor.execute("UPDATE collections SET name = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?", (new_name, collection_id))

    if payload.description is not None:
        cursor.execute(
            "UPDATE collections SET description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (payload.description.strip(), collection_id),
        )

    if payload.tags is not None:
        cursor.execute(
            "UPDATE collections SET tags = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (json.dumps(_normalize_tags(payload.tags)), collection_id),
        )

    conn.commit()
    conn.close()
    return {"success": True, "message": "Collection updated."}


@router.post("/{collection_id}/duplicate")
def duplicate_collection(collection_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute(
        "SELECT id, name, description, tags FROM collections WHERE id = ?",
        (collection_id,),
    ).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    base_name = f"{row['name']} (Copy)"
    candidate = base_name
    suffix = 2
    while cursor.execute("SELECT 1 FROM collections WHERE name = ?", (candidate,)).fetchone():
        candidate = f"{row['name']} (Copy {suffix})"
        suffix += 1

    new_id = f"col_{uuid.uuid4().hex[:10]}"
    cursor.execute(
        "INSERT INTO collections (id, name, description, tags) VALUES (?, ?, ?, ?)",
        (new_id, candidate, row["description"] or "", row["tags"] or "[]"),
    )

    doc_rows = cursor.execute(
        "SELECT document_filename FROM collection_documents WHERE collection_id = ?",
        (collection_id,),
    ).fetchall()
    for dr in doc_rows:
        cursor.execute(
            "INSERT OR IGNORE INTO collection_documents (collection_id, document_filename) VALUES (?, ?)",
            (new_id, dr["document_filename"]),
        )

    conn.commit()
    conn.close()
    return {"success": True, "message": f"Duplicated as '{candidate}'.", "collection_id": new_id}


@router.delete("/{collection_id}")
def delete_collection(collection_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute("SELECT name FROM collections WHERE id = ?", (collection_id,)).fetchone()
    if not row:
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    cursor.execute("DELETE FROM collections WHERE id = ?", (collection_id,))
    conn.commit()
    conn.close()
    return {"success": True, "message": f"Collection '{row['name']}' deleted. Original documents remain in Knowledge Library."}


@router.post("/{collection_id}/documents")
def add_documents_to_collection(collection_id: str, payload: CollectionDocumentsRequest):
    conn = get_connection()
    cursor = conn.cursor()
    if not cursor.execute("SELECT 1 FROM collections WHERE id = ?", (collection_id,)).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    added = 0
    for fn in dict.fromkeys(payload.filenames):
        if fn and fn.strip():
            cursor.execute(
                "INSERT OR IGNORE INTO collection_documents (collection_id, document_filename) VALUES (?, ?)",
                (collection_id, fn.strip()),
            )
            if cursor.rowcount > 0:
                added += 1

    cursor.execute("UPDATE collections SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", (collection_id,))
    conn.commit()
    conn.close()
    return {"success": True, "added": added, "message": f"Added {added} document(s) to collection."}


@router.delete("/{collection_id}/documents/{filename}")
def remove_document_from_collection(collection_id: str, filename: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM collection_documents WHERE collection_id = ? AND document_filename = ?",
        (collection_id, filename),
    )
    if cursor.rowcount == 0:
        conn.close()
        raise HTTPException(status_code=404, detail="Document not found in this collection.")

    cursor.execute("UPDATE collections SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", (collection_id,))
    conn.commit()
    conn.close()
    return {
        "success": True,
        "message": f"Removed '{filename}' from collection. Original document remains in Knowledge Library.",
    }


@router.post("/{collection_id}/upload")
def upload_to_collection(
    collection_id: str,
    files: List[UploadFile] = File(...),
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
):
    user_id = resolve_request_user_id(authorization=authorization, x_user_id=x_user_id)
    conn = get_connection()
    cursor = conn.cursor()
    if not cursor.execute("SELECT 1 FROM collections WHERE id = ?", (collection_id,)).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")
    conn.close()

    uploaded_results = []
    for file in files:
        if not file.filename:
            continue
        ext = Path(file.filename).suffix.lower()
        if ext not in SUPPORTED_EXTENSIONS:
            raise HTTPException(
                status_code=400,
                detail=f"Unsupported file format '{ext}'. Supported: {', '.join(sorted(SUPPORTED_EXTENSIONS))}",
            )

        file_path, storage_key = save_uploaded_file(file.filename, file.file)
        stats = ingest_document(file_path, storage_key=storage_key, user_id=user_id)

        conn = get_connection()
        cursor = conn.cursor()
        cursor.execute(
            "INSERT OR IGNORE INTO collection_documents (collection_id, document_filename) VALUES (?, ?)",
            (collection_id, file.filename),
        )
        cursor.execute("UPDATE collections SET updated_at = CURRENT_TIMESTAMP WHERE id = ?", (collection_id,))
        conn.commit()
        conn.close()
        uploaded_results.append(stats)

    return {
        "success": True,
        "files_processed": len(uploaded_results),
        "documents": uploaded_results,
        "message": f"Uploaded and indexed {len(uploaded_results)} document(s) into collection.",
    }


@router.post("/{collection_id}/sessions")
def create_collection_session(collection_id: str, payload: CollectionSessionCreateRequest):
    conn = get_connection()
    cursor = conn.cursor()
    if not cursor.execute("SELECT 1 FROM collections WHERE id = ?", (collection_id,)).fetchone():
        conn.close()
        raise HTTPException(status_code=404, detail="Collection not found.")

    sid = payload.session_id or f"session_{uuid.uuid4().hex[:10]}"
    cursor.execute(
        """
        INSERT INTO collection_sessions (session_id, collection_id, title)
        VALUES (?, ?, ?)
        ON CONFLICT(session_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
        """,
        (sid, collection_id, payload.title),
    )
    conn.commit()
    conn.close()
    return {"success": True, "session_id": sid}


@router.patch("/{collection_id}/sessions/{session_id}")
def rename_collection_session(collection_id: str, session_id: str, payload: CollectionSessionUpdateRequest):
    title = payload.title.strip()
    if not title:
        raise HTTPException(status_code=400, detail="Title cannot be empty.")

    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE collection_sessions SET title = ?, updated_at = CURRENT_TIMESTAMP WHERE collection_id = ? AND session_id = ?",
        (title, collection_id, session_id),
    )
    cursor.execute("UPDATE chat_messages SET title = ? WHERE session_id = ?", (title, session_id))
    conn.commit()
    conn.close()
    return {"success": True, "message": "Conversation renamed."}


@router.delete("/{collection_id}/sessions/{session_id}")
def delete_collection_session(collection_id: str, session_id: str):
    conn = get_connection()
    cursor = conn.cursor()
    cursor.execute(
        "DELETE FROM collection_sessions WHERE collection_id = ? AND session_id = ?",
        (collection_id, session_id),
    )
    cursor.execute("DELETE FROM chat_messages WHERE session_id = ?", (session_id,))
    conn.commit()
    conn.close()
    return {"success": True, "message": "Conversation deleted."}
