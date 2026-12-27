"""End-to-end persistence, re-upload deduplication, and conversation-document tests."""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.database import get_documents, initialize_database


def run_tests():
    initialize_database.cache_clear()
    initialize_database()
    client = TestClient(app)

    tag = uuid.uuid4().hex[:8]
    fname = f"persist_test_{tag}.txt"
    session_id = f"persist_sess_{tag}"

    try:
        # 1. Invalid file format must fail cleanly (400)
        r_bad = client.post(
            "/upload",
            files={"files": (f"bad_{tag}.exe", io.BytesIO(b"MZ"), "application/octet-stream")},
        )
        assert r_bad.status_code == 400

        # 2. Upload v1 of document -> verify storage_key & indexing_status
        v1_text = f"Project Helios v1 secret code: ALPHA-1111-{tag}.\n"
        r_up1 = client.post(
            "/upload",
            files={"files": (fname, io.BytesIO(v1_text.encode("utf-8")), "text/plain")},
        )
        assert r_up1.status_code == 200, r_up1.text
        up1_doc = r_up1.json()["documents"][0]
        assert up1_doc.get("storage_key"), "Missing unique storage_key!"
        assert up1_doc.get("indexing_status") == "completed"

        db_docs = [d for d in get_documents() if d["filename"] == fname]
        assert len(db_docs) == 1
        assert db_docs[0]["storage_key"] == up1_doc["storage_key"]
        assert db_docs[0]["indexing_status"] == "completed"

        # 3. Re-upload v2 with same filename -> old v1 content must NOT remain in ChromaDB
        v2_text = f"Project Helios v2 secret code: OMEGA-9999-{tag}.\n"
        r_up2 = client.post(
            "/upload",
            files={"files": (fname, io.BytesIO(v2_text.encode("utf-8")), "text/plain")},
        )
        assert r_up2.status_code == 200, r_up2.text

        # 4. Ask a question scoped to fname -> verify v2 answer + conversation_documents linkage
        r_ask = client.post(
            "/ask",
            json={
                "session_id": session_id,
                "document": fname,
                "question": "What is the Project Helios secret code?",
            },
        )
        assert r_ask.status_code == 200, r_ask.text
        ans = r_ask.json()["data"]["answer"]
        assert f"OMEGA-9999-{tag}" in ans, f"Expected v2 code, got: {ans}"
        assert f"ALPHA-1111-{tag}" not in ans, f"Old v1 chunk leaked after re-upload: {ans}"

        # 5. Reopen conversation via GET /chat/{session_id} -> must restore messages + associated documents
        r_hist = client.get(f"/chat/{session_id}")
        assert r_hist.status_code == 200, r_hist.text
        hist = r_hist.json()
        assert len(hist["messages"]) >= 2
        assert fname in hist.get("documents", []), f"Conversation did not retain associated doc: {hist}"

        # 6. Delete document -> verify removed from /documents and GET /chat/{session_id}.documents
        r_del = client.delete(f"/documents/{fname}")
        assert r_del.status_code == 200, r_del.text
        r_hist_after = client.get(f"/chat/{session_id}")
        assert fname not in r_hist_after.json().get("documents", [])

        print("ALL PERSISTENCE & PARITY TESTS PASSED (6/6 checks)!")
    finally:
        try:
            client.delete(f"/documents/{fname}")
        except Exception:
            pass
        try:
            client.delete(f"/chat/{session_id}")
        except Exception:
            pass


if __name__ == "__main__":
    run_tests()
