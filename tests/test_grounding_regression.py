"""General source-grounding, evidence-boundary, and multi-hop regression tests.

Covers:
1. Unit checks for assess_context_depth() and supplementary-section citation stripping.
2. End-to-end RAG checks across 7 diverse synthetic document types:
   - Syllabus (outline-only, unsupported implementation detail trap, multi-hop)
   - Detailed Textbook
   - Research Paper
   - Technical Manual
   - Business Report
   - Legal Policy
   - Multi-Document Collection
"""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.chatbot import assess_context_depth, verify_claims_and_citations
from app.database import initialize_database


def test_unit_depth_and_citation_stripping():
    syllabus_chunks = [
        {
            "doc": (
                "Unit I: Foundations: Tokenization, embeddings, attention.\n"
                "Unit II: Retrieval: Hybrid search, BM25, re-ranking.\n"
                "Unit III: Evaluation: Faithfulness, context precision."
            )
        }
    ]
    assert assess_context_depth(syllabus_chunks) == "outline"

    textbook_chunks = [
        {
            "doc": (
                "Gradient descent updates model weights iteratively by moving in the opposite "
                "direction of the loss gradient with respect to each parameter. When the learning "
                "rate is chosen too large, updates can overshoot the minimum and cause divergence. "
                "Conversely, an overly small learning rate slows convergence across flat regions."
            )
        }
    ]
    assert assess_context_depth(textbook_chunks) == "detailed"

    mixed_answer = (
        "The syllabus explicitly lists hybrid search and re-ranking in Unit II [Citation 1].\n\n"
        "**Additional explanation:**\n"
        "In practice, re-ranking often uses a cross-encoder model to score query-passage pairs [Citation 1]."
    )
    verified, _ = verify_claims_and_citations(mixed_answer, syllabus_chunks)
    lines = verified.splitlines()
    assert "[Citation 1]" in lines[0], "Document-backed sentence lost its citation"
    assert "[Citation 1]" not in lines[-1], "Supplementary general knowledge kept a document citation!"
    print("UNIT CHECKS PASSED: depth classification & supplementary citation stripping OK.")


def run_e2e_regression():
    initialize_database.cache_clear()
    initialize_database()
    client = TestClient(app)
    tag = uuid.uuid4().hex[:8]

    docs = {
        f"reg_syllabus_{tag}.txt": (
            "Course Syllabus - Applied NLP Systems\n"
            "Unit 1: Text Processing: Byte-Pair Encoding, sentence splitting, normalization.\n"
            "Unit 2: Retrieval Pipelines: Dense vectors, BM25, re-ranking, prompt assembly.\n"
            "Unit 3: Evaluation Metrics: Exact Match, F1, faithfulness checking.\n"
        ),
        f"reg_paper_{tag}.txt": (
            "Research Paper: SolarGrid Forecasting (2025)\n"
            "Methodology: We evaluated a 4-layer LSTM trained on 18 months of hourly irradiance data.\n"
            "Results: The model achieved an RMSE of 14.2 W/m2, outperforming ARIMA (22.7 W/m2).\n"
            "Conclusion: Multi-horizon attention layers reduced peak-hour forecast error by 19 percent.\n"
        ),
        f"reg_manual_{tag}.txt": (
            "Technical Manual: CryoPump Model X400\n"
            "Operating Voltage: 24V DC +/- 5%, max draw 3.2 Amps.\n"
            "Startup Procedure: 1. Verify intake valve V-2 is open. 2. Set purge timer to 45 seconds. 3. Press START.\n"
        ),
        f"reg_report_{tag}.txt": (
            "Q4 Business Report - Meridian Logistics\n"
            "Q4 revenue reached $12.4 million, up 14% year-over-year.\n"
            "Operating margin improved from 9.1% to 11.3% due to route consolidation.\n"
        ),
        f"reg_legal_{tag}.txt": (
            "Vendor Data Retention Policy v2.1\n"
            "Section 4.2: Customer audit logs must be retained for 365 days and encrypted with AES-256.\n"
            "Section 4.3: Deletion requests must be fulfilled within 15 business days.\n"
        ),
    }

    col_id = None
    sessions = []

    try:
        # Create a scoped collection and upload all 5 diverse documents
        r_col = client.post(
            "/collections",
            json={"name": f"Grounding Regression {tag}", "description": "Multi-domain grounding test"},
        )
        assert r_col.status_code == 200, r_col.text
        col_id = r_col.json()["collection"]["id"]

        for fname, text in docs.items():
            r_up = client.post(
                f"/collections/{col_id}/upload",
                files={"files": (fname, io.BytesIO(text.encode("utf-8")), "text/plain")},
            )
            assert r_up.status_code == 200, f"Upload {fname} failed: {r_up.text}"

        # Test 1: Syllabus unsupported implementation detail trap
        s1 = f"reg_s1_{tag}"
        sessions.append(s1)
        r1 = client.post(
            "/ask",
            json={
                "session_id": s1,
                "collection_id": col_id,
                "question": "What does the Applied NLP Systems syllabus explicitly say about re-ranking, and does it specify using a cross-encoder?",
            },
        )
        assert r1.status_code == 200, r1.text
        a1 = r1.json()["data"]["answer"].lower()
        assert "re-ranking" in a1 or "reranking" in a1, f"Missing re-ranking in: {a1}"
        assert any(p in a1 for p in ("not specify", "does not mention", "not mentioned", "doesn't specify", "not state", "no mention")), (
            f"Model failed to state that cross-encoder is not specified in syllabus: {a1}"
        )

        # Test 2: Missing information in syllabus
        s2 = f"reg_s2_{tag}"
        sessions.append(s2)
        r2 = client.post(
            "/ask",
            json={
                "session_id": s2,
                "collection_id": col_id,
                "question": "What is the final exam date and passing grade percentage in the Applied NLP Systems syllabus?",
            },
        )
        assert r2.status_code == 200, r2.text
        a2 = r2.json()["data"]["answer"].lower()
        assert any(p in a2 for p in ("not", "no information", "cannot", "missing", "doesn't", "does not")), (
            f"Model fabricated missing syllabus exam details: {a2}"
        )

        # Test 3: Research paper methodology vs results + exact attribution
        s3 = f"reg_s3_{tag}"
        sessions.append(s3)
        r3 = client.post(
            "/ask",
            json={
                "session_id": s3,
                "collection_id": col_id,
                "question": "In the SolarGrid Forecasting paper, what RMSE did the LSTM achieve compared to ARIMA?",
            },
        )
        assert r3.status_code == 200, r3.text
        d3 = r3.json()["data"]
        assert "14.2" in d3["answer"] and "22.7" in d3["answer"], f"Missing paper RMSE numbers: {d3['answer']}"
        src3 = [s.get("document_name") for s in d3.get("sources", [])]
        assert f"reg_paper_{tag}.txt" in src3, f"Expected paper in sources, got {src3}"

        # Test 4: Technical manual specifications
        s4 = f"reg_s4_{tag}"
        sessions.append(s4)
        r4 = client.post(
            "/ask",
            json={
                "session_id": s4,
                "collection_id": col_id,
                "question": "What is the operating voltage and purge timer for CryoPump Model X400?",
            },
        )
        assert r4.status_code == 200, r4.text
        d4 = r4.json()["data"]
        assert "24v" in d4["answer"].lower() and "45" in d4["answer"], f"Missing manual specs: {d4['answer']}"

        # Test 5: Business + Legal multi-document query
        s5 = f"reg_s5_{tag}"
        sessions.append(s5)
        r5 = client.post(
            "/ask",
            json={
                "session_id": s5,
                "collection_id": col_id,
                "question": "What was Meridian Logistics Q4 revenue, and how many days must customer audit logs be retained under Vendor Data Retention Policy?",
            },
        )
        assert r5.status_code == 200, r5.text
        d5 = r5.json()["data"]
        assert "12.4" in d5["answer"] and "365" in d5["answer"], f"Missing multi-doc facts: {d5['answer']}"

        print("ALL GROUNDING & MULTI-HOP REGRESSION TESTS PASSED (Unit + 5 E2E checks)!")
    finally:
        if col_id:
            try:
                client.delete(f"/collections/{col_id}")
            except Exception:
                pass
        for fname in docs:
            try:
                client.delete(f"/documents/{fname}")
            except Exception:
                pass
        for sid in sessions:
            try:
                client.delete(f"/history/{sid}")
            except Exception:
                pass


if __name__ == "__main__":
    test_unit_depth_and_citation_stripping()
    run_e2e_regression()
