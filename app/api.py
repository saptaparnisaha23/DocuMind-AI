import sys
import os
import time
from datetime import datetime

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

def safe_print(*args, **kwargs):
    try:
        print(*args, **kwargs)
    except Exception:
        try:
            cleaned = [str(a).encode("ascii", "replace").decode("ascii") for a in args]
            print(*cleaned, **kwargs)
        except Exception:
            pass

import json
from fastapi import FastAPI, Header
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from app.security_guard import resolve_request_user_id
from app.rag_config import get_public_rag_config, update_rag_config

from app.database import initialize_database, get_conversation_documents
from app.storage import DATA_DIR, DB_PATH, CHROMA_DIR, UPLOADS_DIR, s3_is_configured

from app.chatbot import ask_question, ask_question_stream
from app.document_routes import router as document_router
from app.collection_routes import router as collection_router
from app.auth.routes import router as auth_router
from app.memory import (
    list_sessions,
    get_history,
    delete_session,
    delete_all_sessions,
    add_message
)
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path

app = FastAPI(
    title="DocuMind-AI API",
    description="AI-powered document question answering system",
    version="1.0.0"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


initialize_database()
app.openai_version="3.0.3"


def log_startup_validation():
    is_render = os.getenv("RENDER", "").lower() == "true"
    use_cloud_emb = is_render or os.getenv("USE_CLOUD_EMBEDDINGS", "").lower() in ("1", "true", "yes")
    has_gemini = bool(os.getenv("GEMINI_API_KEY", "").strip())
    safe_print("\n=== DocuMind-AI Production & Storage Validation ===")
    safe_print(f"  DATA_DIR          : {DATA_DIR}")
    safe_print(f"  DB_PATH           : {DB_PATH}")
    safe_print(f"  CHROMA_DIR        : {CHROMA_DIR}")
    safe_print(f"  UPLOADS_DIR       : {UPLOADS_DIR}")
    safe_print(f"  Object Storage S3 : {'ENABLED' if s3_is_configured() else 'DISABLED (local/disk only)'}")
    safe_print(f"  Embedding Backend : {'gemini-embedding-001 (cloud)' if (use_cloud_emb and has_gemini) else 'all-MiniLM-L6-v2 (local)'}")
    safe_print(f"  GEMINI_API_KEY    : {'CONFIGURED' if has_gemini else 'MISSING!'}")
    safe_print("===================================================\n")


log_startup_validation()

# Auto-ingest any existing documents in uploads/ directory that are not yet indexed in ChromaDB
def sync_uploaded_documents():
    try:
        from app.embed import get_chroma_collection
        from app.ingest import ingest_document
        coll = get_chroma_collection()
        existing = set()
        try:
            res = coll.get(include=["metadatas"])
            for m in res.get("metadatas", []):
                if m and "document" in m:
                    existing.add(m["document"])
        except Exception:
            pass

        if UPLOADS_DIR.exists():
            for file_path in UPLOADS_DIR.glob("*.*"):
                if file_path.is_file() and file_path.name not in existing:
                    try:
                        print(f"Auto-ingesting existing uploaded file: {file_path.name}")
                        ingest_document(file_path)
                    except Exception as err:
                        print(f"Error auto-ingesting {file_path.name}: {err}")
    except Exception as e:
        print(f"Error syncing uploaded documents: {e}")


if os.getenv("RENDER", "").lower() == "true" or os.getenv("SYNC_EXISTING_UPLOADS", "").lower() in ("1", "true", "yes"):
    sync_uploaded_documents()

# Preload embedding model in background so first upload/query is instant
def _preload_embedding_model():
    try:
        from app.embed import get_model
        get_model()
    except Exception:
        pass

import threading
threading.Thread(target=_preload_embedding_model, daemon=True).start()

# Register Document & Auth Routes
app.include_router(document_router)
app.include_router(collection_router)
app.include_router(auth_router)


class QuestionRequest(BaseModel):
    session_id: str
    question: str
    document: str | None = None
    documents: list[str] | None = None
    request_id: str | None = None
    analysis_mode: str | None = None
    collection_id: str | None = None
    user_id: str | None = None


@app.get("/")
def home():
    return {
        "success": True,
        "message": "Welcome to DocuMind-AI API 🚀",
        "version": "1.0.0"
    }


@app.get("/health")
def health():
    return {
        "success": True,
        "status": "healthy",
        "timestamp": datetime.now().isoformat()
    }


class RagConfigUpdateRequest(BaseModel):
    chunk_size: int | None = None
    chunk_overlap: int | None = None
    default_top_k: int | None = None
    max_total_chunks: int | None = None
    max_context_chars: int | None = None
    use_cross_encoder: bool | None = None


@app.get("/rag-config")
def get_rag_config():
    return {
        "success": True,
        "config": get_public_rag_config(),
    }


@app.patch("/rag-config")
def patch_rag_config(payload: RagConfigUpdateRequest):
    updated = update_rag_config(payload.model_dump(exclude_none=True))
    return {
        "success": True,
        "message": "RAG configuration updated.",
        "config": updated,
    }

@app.get("/chats")
def get_all_chats():

    return {
        "success": True,
        "count": len(list_sessions()),
        "chats": list_sessions()
    }

@app.delete("/chat/{session_id}")
def delete_chat(session_id: str):

    delete_session(session_id)

    return {
        "success": True,
        "message": "Chat deleted successfully."
    }


@app.delete("/chats")
def delete_all_chats():
    delete_all_sessions()
    return {
        "success": True,
        "message": "All chat sessions deleted successfully."
    }
@app.get("/chat/{session_id}")
def load_chat(session_id: str):

    history = get_history(session_id)

    return {
        "success": True,
        "messages": history,
        "documents": get_conversation_documents(session_id),
    }
@app.post("/ask")
def ask(
    data: QuestionRequest,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
):
    start_time = time.time()
    user_id = resolve_request_user_id(
        authorization=authorization,
        x_user_id=x_user_id,
        explicit_user_id=data.user_id,
    )
    safe_print(f"\n[API Server] Incoming /ask Request received at {datetime.now().strftime('%H:%M:%S.%f')[:-3]}")
    safe_print(f"  Session ID: {data.session_id}")
    safe_print(f"  Question: '{data.question}'")
    safe_print(f"  Filter Document: {data.document}")
    safe_print(f"  Filter Documents List: {data.documents}")

    try:
        result = ask_question(
            session_id=data.session_id,
            question=data.question,
            document=data.document,
            documents=data.documents,
            analysis_mode=data.analysis_mode,
            collection_id=data.collection_id,
            user_id=user_id,
        )
    except Exception as e:
        import traceback
        traceback.print_exc()
        result = {
            "success": True,
            "answer": f"An unexpected backend error occurred: {str(e)}",
            "sources": [],
            "confidence": 0
        }

    execution_time = round(time.time() - start_time, 3)
    safe_print(f"[API Server] Request completed in {execution_time}s ({round(execution_time*1000)}ms)\n")

    return {
        "success": True,
        "message": "Answer generated successfully",
        "data": {
            "answer": result.get("answer", "No answer generated."),
            "sources": result.get("sources", []),
            "confidence": result.get("confidence", 0)
        },
        "response_time": f"{execution_time} sec",
        "timestamp": datetime.now().isoformat()
    }


@app.post("/ask/stream")
def ask_stream(
    data: QuestionRequest,
    authorization: str | None = Header(default=None),
    x_user_id: str | None = Header(default=None),
):
    user_id = resolve_request_user_id(
        authorization=authorization,
        x_user_id=x_user_id,
        explicit_user_id=data.user_id,
    )
    safe_print(f"\n[API Server] Incoming /ask/stream Request received at {datetime.now().strftime('%H:%M:%S.%f')[:-3]}")
    safe_print(f"  Session ID: {data.session_id} | Question: '{data.question}'")

    def event_generator():
        req_id = data.request_id
        try:
            for event in ask_question_stream(
                session_id=data.session_id,
                question=data.question,
                document=data.document,
                documents=data.documents,
                request_id=req_id,
                analysis_mode=data.analysis_mode,
                collection_id=data.collection_id,
                user_id=user_id,
            ):
                yield f"data: {json.dumps(event)}\n\n"
        except Exception as err:
            yield f"data: {json.dumps({'type': 'error', 'request_id': req_id, 'message': str(err)})}\n\n"

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )