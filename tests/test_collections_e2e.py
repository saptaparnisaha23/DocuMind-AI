"""End-to-end verification tests for Workspaces & Collections (Phases 1-8).

Tests SQLite persistence, API routes, collection-scoped RAG isolation,
document management (without deleting Knowledge Library originals),
collection chat sessions, insights, and duplicate/empty edge cases.
"""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.database import initialize_database


def run_tests():
    initialize_database.cache_clear()
    initialize_database()

    client = TestClient(app)

    tag = uuid.uuid4().hex[:8]
    col_a_id = None
    col_b_id = None
    col_dup_id = None
    col_empty_id = None

    doc_a_name = f"e2e_col_a_{tag}.txt"
    doc_b_name = f"e2e_col_b_{tag}.txt"

    doc_a_text = (
        "Nebula Protocol Specification (Test Document Alpha).\n"
        "The Nebula Protocol uses a consensus quorum factor of 77421 "
        "and operates exclusively on Port 9411 in Orbit Sector 9.\n"
        "Its primary validator algorithm is called Starlight-BFT.\n"
    )
    doc_b_text = (
        "Oceanic Telemetry Guide (Test Document Beta).\n"
        "The DeepSea Sensor Array measures salinity at 35.4 PSU "
        "at Abyssal Station 408 using the Trench-Sonar V3 transducer.\n"
    )

    session_a = f"e2e_sess_a_{tag}"
    session_empty = f"e2e_sess_empty_{tag}"

    try:
        # 1. Create empty collection & verify duplicate-name validation (409)
        r = client.post(
            "/collections",
            json={
                "name": f"E2E Empty {tag}",
                "description": "Empty collection for testing",
                "tags": ["e2e", "empty"],
            },
        )
        assert r.status_code == 200, f"Create empty collection failed: {r.text}"
        col_empty_id = r.json()["collection"]["id"]

        r_dup_name = client.post(
            "/collections",
            json={"name": f"E2E Empty {tag}", "description": "Duplicate"},
        )
        assert r_dup_name.status_code == 409, f"Expected 409 for duplicate name, got {r_dup_name.status_code}"

        # 2. Create Collection A and Collection B
        r_a = client.post(
            "/collections",
            json={
                "name": f"E2E Alpha {tag}",
                "description": "Alpha physics & protocol workspace",
                "tags": ["alpha", "protocol"],
            },
        )
        assert r_a.status_code == 200, r_a.text
        col_a_id = r_a.json()["collection"]["id"]

        r_b = client.post(
            "/collections",
            json={
                "name": f"E2E Beta {tag}",
                "description": "Oceanic telemetry workspace",
                "tags": ["beta", "ocean"],
            },
        )
        assert r_b.status_code == 200, r_b.text
        col_b_id = r_b.json()["collection"]["id"]

        # 3. Upload & ingest Doc A directly into Collection A, Doc B into Collection B
        r_up_a = client.post(
            f"/collections/{col_a_id}/upload",
            files={"files": (doc_a_name, io.BytesIO(doc_a_text.encode("utf-8")), "text/plain")},
        )
        assert r_up_a.status_code == 200, f"Upload to Col A failed: {r_up_a.text}"
        assert r_up_a.json().get("files_processed") == 1

        r_up_b = client.post(
            f"/collections/{col_b_id}/upload",
            files={"files": (doc_b_name, io.BytesIO(doc_b_text.encode("utf-8")), "text/plain")},
        )
        assert r_up_b.status_code == 200, f"Upload to Col B failed: {r_up_b.text}"
        assert r_up_b.json().get("files_processed") == 1

        # 4. Verify Collection A overview, summary stats, and detail insights
        r_list = client.get("/collections")
        assert r_list.status_code == 200, r_list.text
        list_data = r_list.json()
        col_a_item = next((c for c in list_data["collections"] if c["id"] == col_a_id), None)
        assert col_a_item is not None, "Collection A not found in GET /collections"
        assert col_a_item["doc_count"] == 1
        assert list_data["summary"]["total_collections"] >= 3

        r_det_a = client.get(f"/collections/{col_a_id}")
        assert r_det_a.status_code == 200, r_det_a.text
        det_a = r_det_a.json()
        assert det_a["collection"]["doc_count"] == 1
        assert det_a["collection"]["total_chunks"] >= 1
        assert det_a["collection"]["total_size_bytes"] > 0
        assert det_a["documents"][0]["filename"] == doc_a_name

        # 5. Add existing Doc A to Collection B (many-to-many without duplicating file), then remove it
        r_add = client.post(f"/collections/{col_b_id}/documents", json={"filenames": [doc_a_name]})
        assert r_add.status_code == 200, r_add.text
        assert r_add.json().get("added") == 1

        r_rem = client.delete(f"/collections/{col_b_id}/documents/{doc_a_name}")
        assert r_rem.status_code == 200, r_rem.text

        # Confirm Doc A is still in Knowledge Library and still in Collection A
        r_docs = client.get("/documents")
        assert r_docs.status_code == 200
        assert doc_a_name in r_docs.json().get("documents", []), "Original doc missing from Knowledge Library!"
        assert doc_b_name in r_docs.json().get("documents", []), "Doc B missing from Knowledge Library!"

        # 6. Rename & edit Collection A details
        r_patch = client.patch(
            f"/collections/{col_a_id}",
            json={"name": f"E2E Alpha Renamed {tag}", "description": "Updated desc", "tags": ["alpha", "renamed"]},
        )
        assert r_patch.status_code == 200, r_patch.text
        r_det_renamed = client.get(f"/collections/{col_a_id}")
        assert r_det_renamed.status_code == 200
        assert r_det_renamed.json()["collection"]["name"] == f"E2E Alpha Renamed {tag}"
        assert r_det_renamed.json()["collection"]["description"] == "Updated desc"

        # 7. Duplicate Collection A
        r_dup = client.post(f"/collections/{col_a_id}/duplicate")
        assert r_dup.status_code == 200, r_dup.text
        col_dup_id = r_dup.json()["collection_id"]
        r_dup_det = client.get(f"/collections/{col_dup_id}")
        assert r_dup_det.status_code == 200
        assert r_dup_det.json()["collection"]["doc_count"] == 1

        # 8. Collection-Scoped AI Chat: Ask Collection A about Nebula Protocol (should find 77421 & Starlight-BFT)
        r_ask_a = client.post(
            "/ask",
            json={
                "session_id": session_a,
                "collection_id": col_a_id,
                "question": "What is the consensus quorum factor and primary validator algorithm in the Nebula Protocol?",
            },
        )
        assert r_ask_a.status_code == 200, f"Ask Col A failed: {r_ask_a.text}"
        ans_a = r_ask_a.json()["data"]
        assert "77421" in ans_a["answer"] or "Starlight" in ans_a["answer"], f"Unexpected Col A answer: {ans_a['answer']}"
        src_names_a = [s.get("document_name") for s in ans_a.get("sources", [])]
        assert doc_a_name in src_names_a, f"Expected {doc_a_name} in sources, got {src_names_a}"
        assert doc_b_name not in src_names_a, "Collection A leaked Collection B document!"

        # 9. Collection Isolation: Ask Collection A about Collection B's Trench-Sonar V3 (must NOT retrieve Doc B)
        r_iso = client.post(
            "/ask",
            json={
                "session_id": session_a,
                "collection_id": col_a_id,
                "question": "What salinity does the DeepSea Sensor Array measure and what transducer does it use?",
            },
        )
        assert r_iso.status_code == 200, r_iso.text
        iso_data = r_iso.json()["data"]
        iso_src_names = [s.get("document_name") for s in iso_data.get("sources", [])]
        assert doc_b_name not in iso_src_names, f"ISOLATION BREACH: {doc_b_name} appeared in Col A sources!"
        assert "35.4" not in iso_data["answer"] and "Trench-Sonar" not in iso_data["answer"], (
            f"ISOLATION BREACH: Col A answered from Col B content: {iso_data['answer']}"
        )

        # 10. Empty Collection Chat: Graceful response with 0 sources
        r_empty_ask = client.post(
            "/ask",
            json={
                "session_id": session_empty,
                "collection_id": col_empty_id,
                "question": "What is inside this collection?",
            },
        )
        assert r_empty_ask.status_code == 200, r_empty_ask.text
        empty_ans = r_empty_ask.json()["data"]
        assert len(empty_ans.get("sources", [])) == 0
        assert "no documents" in empty_ans["answer"].lower() or "empty" in empty_ans["answer"].lower()

        # 11. Collection-specific chat history: verify persisted, rename, delete
        r_det_after = client.get(f"/collections/{col_a_id}")
        assert r_det_after.status_code == 200
        sess_ids = [s["session_id"] for s in r_det_after.json().get("sessions", [])]
        assert session_a in sess_ids, f"Session {session_a} not persisted under Collection A!"

        r_ren_s = client.patch(
            f"/collections/{col_a_id}/sessions/{session_a}",
            json={"title": "Nebula Protocol Q&A"},
        )
        assert r_ren_s.status_code == 200, r_ren_s.text

        r_del_s = client.delete(f"/collections/{col_a_id}/sessions/{session_a}")
        assert r_del_s.status_code == 200, r_del_s.text

        # 12. Delete Collection A & verify Doc A still remains in Knowledge Library
        r_del_a = client.delete(f"/collections/{col_a_id}")
        assert r_del_a.status_code == 200, r_del_a.text
        col_a_id = None

        r_docs_after = client.get("/documents")
        assert doc_a_name in r_docs_after.json().get("documents", []), "Deleting collection deleted Knowledge Library document!"

        print("ALL E2E COLLECTION TESTS PASSED (12/12 checks)!")
    finally:
        # Clean up synthetic collections, documents, and sessions
        for cid in [col_a_id, col_b_id, col_dup_id, col_empty_id]:
            if cid:
                try:
                    client.delete(f"/collections/{cid}")
                except Exception:
                    pass
        for fname in [doc_a_name, doc_b_name]:
            try:
                client.delete(f"/documents/{fname}")
            except Exception:
                pass
        for sid in [session_a, session_empty]:
            try:
                client.delete(f"/history/{sid}")
            except Exception:
                pass


if __name__ == "__main__":
    run_tests()
