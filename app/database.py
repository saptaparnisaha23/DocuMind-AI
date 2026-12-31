import sqlite3
from pathlib import Path
from functools import lru_cache

from app.storage import DB_PATH

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DB_NAME = str(DB_PATH)


def get_connection():
    conn = sqlite3.connect(DB_NAME)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


@lru_cache(maxsize=None)
def initialize_database():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS chat_messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            session_id TEXT NOT NULL,
            role TEXT NOT NULL,
            content TEXT NOT NULL,
            title TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    cursor.execute("""
        CREATE TABLE IF NOT EXISTS documents(
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            filename TEXT UNIQUE NOT NULL,
            extension TEXT,
            file_size INTEGER DEFAULT 0,
            page_count INTEGER DEFAULT 0,
            slide_count INTEGER DEFAULT 0,
            chunks INTEGER DEFAULT 0,
            document_id TEXT,
            uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    # Check and add new columns if table existed previously without them
    existing_cols = [row[1] for row in cursor.execute("PRAGMA table_info(documents)").fetchall()]
    columns_to_add = [
        ("extension", "TEXT"),
        ("file_size", "INTEGER DEFAULT 0"),
        ("page_count", "INTEGER DEFAULT 0"),
        ("slide_count", "INTEGER DEFAULT 0"),
        ("document_id", "TEXT"),
        ("storage_key", "TEXT"),
        ("indexing_status", "TEXT DEFAULT 'completed'"),
        ("error_message", "TEXT"),
        ("user_id", "TEXT DEFAULT 'public'"),
        ("content_hash", "TEXT"),
    ]
    for col_name, col_def in columns_to_add:
        if col_name not in existing_cols:
            cursor.execute(f"ALTER TABLE documents ADD COLUMN {col_name} {col_def}")

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS session_retrieval_memory (
            session_id TEXT PRIMARY KEY,
            topic TEXT,
            documents TEXT,
            compared_documents TEXT,
            chapter TEXT,
            page INTEGER,
            entity TEXT,
            mode TEXT,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS collections (
            id TEXT PRIMARY KEY,
            name TEXT UNIQUE NOT NULL COLLATE NOCASE,
            description TEXT DEFAULT '',
            tags TEXT DEFAULT '[]',
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS collection_documents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            document_filename TEXT NOT NULL,
            added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            UNIQUE(collection_id, document_filename)
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS collection_sessions (
            session_id TEXT PRIMARY KEY,
            collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
            title TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)

    cursor.execute("""
        CREATE TABLE IF NOT EXISTS conversation_documents (
            session_id TEXT NOT NULL,
            document_filename TEXT NOT NULL,
            added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY (session_id, document_filename)
        )
    """)

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_docs_cid ON collection_documents(collection_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_docs_fn ON collection_documents(document_filename)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_sess_cid ON collection_sessions(collection_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_conv_docs_sid ON conversation_documents(session_id)")

    conn.commit()
    conn.close()


def update_chat_title(session_id, title):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        UPDATE chat_messages
        SET title = ?
        WHERE session_id = ?
    """, (title, session_id))

    conn.commit()
    conn.close()


def add_document(
    filename,
    chunks,
    extension=None,
    file_size=0,
    page_count=0,
    slide_count=0,
    document_id=None,
    storage_key=None,
    indexing_status="completed",
    error_message=None,
    user_id="public",
    content_hash=None,
):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT OR REPLACE INTO documents(
            filename, chunks, extension, file_size, page_count, slide_count,
            document_id, storage_key, indexing_status, error_message, user_id, content_hash
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        filename,
        chunks,
        extension,
        file_size,
        page_count,
        slide_count,
        document_id,
        storage_key,
        indexing_status,
        error_message,
        user_id or "public",
        content_hash,
    ))

    conn.commit()
    conn.close()


def find_duplicate_document_by_hash(content_hash: str, user_id: str | None = None) -> str | None:
    if not content_hash:
        return None
    conn = get_connection()
    cursor = conn.cursor()
    if user_id and user_id != "public":
        row = cursor.execute(
            "SELECT filename FROM documents WHERE content_hash = ? AND (user_id = ? OR user_id = 'public' OR user_id IS NULL) LIMIT 1",
            (content_hash, user_id),
        ).fetchone()
    else:
        row = cursor.execute(
            "SELECT filename FROM documents WHERE content_hash = ? LIMIT 1",
            (content_hash,),
        ).fetchone()
    conn.close()
    return row["filename"] if row else None


def get_document_owner(filename: str) -> str | None:
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute("SELECT user_id FROM documents WHERE filename = ?", (filename,)).fetchone()
    conn.close()
    return row["user_id"] if row and row["user_id"] else None


def get_allowed_documents_for_user(user_id: str | None) -> set[str] | None:
    """
    Return the set of document filenames accessible to user_id.
    When user_id is None, returns None (unrestricted internal mode).
    When user_id is 'public', returns docs with user_id='public' or NULL.
    When user_id is a specific user, returns docs owned by that user_id
    plus shared workspace docs ('public' / NULL), while strictly excluding
    documents owned by other users.
    """
    if user_id is None:
        return None
    uid = user_id.strip() or "public"
    conn = get_connection()
    cursor = conn.cursor()
    if uid == "public":
        rows = cursor.execute(
            "SELECT filename FROM documents WHERE user_id = 'public' OR user_id IS NULL"
        ).fetchall()
    else:
        rows = cursor.execute(
            "SELECT filename FROM documents WHERE user_id = ? OR user_id = 'public' OR user_id IS NULL",
            (uid,),
        ).fetchall()
    conn.close()
    return {r["filename"] for r in rows}


def check_document_access(filename: str, user_id: str | None) -> str:
    """
    Distinguish authorization status for a document filename:
      - 'allowed': user owns the document or it is a shared/public workspace document
      - 'denied': document exists and is owned by a different user
      - 'not_found': document has no metadata record and is missing from uploads
    """
    if user_id is None:
        return "allowed"
    uid = user_id.strip() or "public"
    owner = get_document_owner(filename)
    if owner is not None:
        if owner == "public" or owner == uid:
            return "allowed"
        return "denied"

    from app.storage import UPLOADS_DIR
    if (UPLOADS_DIR / filename).exists():
        return "allowed"
    return "not_found"


def get_documents():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, filename, extension, file_size, page_count, slide_count, chunks,
               document_id, storage_key, indexing_status, error_message, uploaded_at
        FROM documents
        ORDER BY uploaded_at DESC
    """)

    rows = cursor.fetchall()
    conn.close()

    return [dict(row) for row in rows]


def get_document_storage_key(filename: str) -> str | None:
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute("SELECT storage_key FROM documents WHERE filename = ?", (filename,)).fetchone()
    conn.close()
    return row["storage_key"] if row and row["storage_key"] else None


def delete_document_metadata(filename):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("DELETE FROM documents WHERE filename=?", (filename,))
    cursor.execute("DELETE FROM collection_documents WHERE document_filename=?", (filename,))
    cursor.execute("DELETE FROM conversation_documents WHERE document_filename=?", (filename,))

    conn.commit()
    conn.close()


def link_conversation_documents(session_id: str, filenames: list[str] | None):
    if not session_id or not filenames:
        return
    clean = [f.strip() for f in dict.fromkeys(filenames) if f and f.strip()]
    if not clean:
        return
    conn = get_connection()
    cursor = conn.cursor()
    for fn in clean:
        cursor.execute(
            "INSERT OR IGNORE INTO conversation_documents (session_id, document_filename) VALUES (?, ?)",
            (session_id, fn),
        )
    conn.commit()
    conn.close()


def get_conversation_documents(session_id: str) -> list[str]:
    if not session_id:
        return []
    conn = get_connection()
    cursor = conn.cursor()
    rows = cursor.execute(
        "SELECT document_filename FROM conversation_documents WHERE session_id = ? ORDER BY added_at ASC",
        (session_id,),
    ).fetchall()
    conn.close()
    return [r["document_filename"] for r in rows]


def get_collection_documents(collection_id: str) -> list[str]:
    conn = get_connection()
    cursor = conn.cursor()
    rows = cursor.execute(
        "SELECT document_filename FROM collection_documents WHERE collection_id = ? ORDER BY added_at DESC",
        (collection_id,),
    ).fetchall()
    conn.close()
    return [r["document_filename"] for r in rows]


def collection_exists(collection_id: str) -> bool:
    conn = get_connection()
    cursor = conn.cursor()
    row = cursor.execute("SELECT 1 FROM collections WHERE id = ?", (collection_id,)).fetchone()
    conn.close()
    return row is not None


def register_collection_session(session_id: str, collection_id: str, title: str | None = None):
    if not session_id or not collection_id:
        return
    conn = get_connection()
    cursor = conn.cursor()
    exists = cursor.execute("SELECT 1 FROM collections WHERE id = ?", (collection_id,)).fetchone()
    if exists:
        cursor.execute(
            """
            INSERT INTO collection_sessions (session_id, collection_id, title)
            VALUES (?, ?, ?)
            ON CONFLICT(session_id) DO UPDATE SET
                updated_at = CURRENT_TIMESTAMP,
                title = COALESCE(collection_sessions.title, excluded.title)
            """,
            (session_id, collection_id, title),
        )
        cursor.execute(
            "UPDATE collections SET updated_at = CURRENT_TIMESTAMP WHERE id = ?",
            (collection_id,),
        )
        conn.commit()
    conn.close()