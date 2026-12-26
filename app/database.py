import sqlite3
from pathlib import Path
from functools import lru_cache

PROJECT_ROOT = Path(__file__).resolve().parent.parent
DB_NAME = str(PROJECT_ROOT / "documind.db")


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

    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_docs_cid ON collection_documents(collection_id)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_docs_fn ON collection_documents(document_filename)")
    cursor.execute("CREATE INDEX IF NOT EXISTS idx_col_sess_cid ON collection_sessions(collection_id)")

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


def add_document(filename, chunks, extension=None, file_size=0, page_count=0, slide_count=0, document_id=None):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        INSERT OR REPLACE INTO documents(filename, chunks, extension, file_size, page_count, slide_count, document_id)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    """, (filename, chunks, extension, file_size, page_count, slide_count, document_id))

    conn.commit()
    conn.close()


def get_documents():
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute("""
        SELECT id, filename, extension, file_size, page_count, slide_count, chunks, document_id, uploaded_at
        FROM documents
        ORDER BY uploaded_at DESC
    """)

    rows = cursor.fetchall()
    conn.close()

    return [dict(row) for row in rows]



def delete_document_metadata(filename):
    conn = get_connection()
    cursor = conn.cursor()

    cursor.execute(
        "DELETE FROM documents WHERE filename=?",
        (filename,)
    )
    cursor.execute(
        "DELETE FROM collection_documents WHERE document_filename=?",
        (filename,)
    )

    conn.commit()
    conn.close()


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