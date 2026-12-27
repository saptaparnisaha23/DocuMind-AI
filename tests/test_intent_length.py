"""Regression tests for User Intent Following, Concise Answers & Adaptive Response Length."""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.chatbot import detect_response_mode
from app.database import initialize_database


def test_intent_mode_classification():
    assert detect_response_mode("Just give me the attention formula.", "formula", "New Topic")[0] == "formula_only"
    assert detect_response_mode("Only give me the final answer.", "general", "New Topic")[0] == "direct_only"
    assert detect_response_mode("What is softmax?", "definition", "New Topic")[0] == "definition"
    assert detect_response_mode("Explain it in simpler words.", "general", "Follow-up")[0] == "short"
    assert detect_response_mode("Now explain in detail.", "explanation", "Follow-up")[0] == "detailed"
    assert detect_response_mode("Solve this numerical step by step.", "general", "New Topic")[0] == "step_by_step"
    assert detect_response_mode("Just the code, no explanation.", "general", "New Topic")[0] == "code_only"
    print("UNIT CHECKS PASSED: detect_response_mode() classified all intent modes.")


def run_e2e_intent_tests():
    initialize_database.cache_clear()
    initialize_database()
    client = TestClient(app)
    tag = uuid.uuid4().hex[:8]
    doc_name = f"intent_ml_{tag}.txt"

    doc_text = (
        "Scaled Dot-Product Attention & Multi-Head Attention\n"
        "Formula: Attention(Q, K, V) = softmax(Q K^T / sqrt(d_k)) V.\n"
        "Softmax converts a vector of raw logits z into probabilities summing to 1 via exp(z_i) / sum(exp(z_j)).\n"
        "Multi-head attention projects Q, K, V into h parallel subspaces, computes attention in each head, and concatenates outputs.\n\n"
        "Parameter-Efficient Fine-Tuning: LoRA vs QLoRA\n"
        "LoRA freezes pretrained weights (typically 16-bit) and trains low-rank adapter matrices A and B.\n"
        "QLoRA quantizes the frozen base model to 4-bit NormalFloat (NF4) with double quantization and trains LoRA adapters in 16-bit, "
        "drastically reducing GPU memory usage compared to standard LoRA.\n"
    )

    col_id = None
    sessions = []

    try:
        r_col = client.post("/collections", json={"name": f"Intent Test {tag}", "description": "Intent control"})
        assert r_col.status_code == 200
        col_id = r_col.json()["collection"]["id"]

        r_up = client.post(
            f"/collections/{col_id}/upload",
            files={"files": (doc_name, io.BytesIO(doc_text.encode("utf-8")), "text/plain")},
        )
        assert r_up.status_code == 200

        # 1. Formula only
        s1 = f"int_s1_{tag}"
        sessions.append(s1)
        r1 = client.post("/ask", json={"session_id": s1, "collection_id": col_id, "question": "Just give me the attention formula."})
        assert r1.status_code == 200
        a1 = r1.json()["data"]["answer"]
        assert "softmax" in a1.lower() and len(a1) <= 280, f"Formula-only response too verbose ({len(a1)} chars): {a1}"

        # 2. Concise definition
        s2 = f"int_s2_{tag}"
        sessions.append(s2)
        r2 = client.post("/ask", json={"session_id": s2, "collection_id": col_id, "question": "What is softmax?"})
        assert r2.status_code == 200
        a2 = r2.json()["data"]["answer"]
        assert "probabilit" in a2.lower() and len(a2) <= 650, f"Definition too verbose ({len(a2)} chars): {a2}"

        # 3. Comparison table
        s3 = f"int_s3_{tag}"
        sessions.append(s3)
        r3 = client.post("/ask", json={"session_id": s3, "collection_id": col_id, "question": "Compare LoRA and QLoRA in a table."})
        assert r3.status_code == 200
        a3 = r3.json()["data"]["answer"]
        assert "|" in a3 and "lora" in a3.lower() and "qlora" in a3.lower(), f"Missing comparison table: {a3}"

        # 4. Detailed explanation followed by "Just give me its formula." follow-up override
        s4 = f"int_s4_{tag}"
        sessions.append(s4)
        r4a = client.post("/ask", json={"session_id": s4, "collection_id": col_id, "question": "Explain multi-head attention in detail."})
        assert r4a.status_code == 200
        a4a = r4a.json()["data"]["answer"]
        assert len(a4a) >= 200, f"Detailed answer too short: {a4a}"

        r4b = client.post("/ask", json={"session_id": s4, "collection_id": col_id, "question": "Just give me its formula."})
        assert r4b.status_code == 200
        a4b = r4b.json()["data"]["answer"]
        assert len(a4b) <= 300 and "softmax" in a4b.lower(), f"Follow-up formula override failed ({len(a4b)} chars): {a4b}"

        # 5. Direct answer only
        s5 = f"int_s5_{tag}"
        sessions.append(s5)
        r5 = client.post("/ask", json={"session_id": s5, "collection_id": col_id, "question": "Only give me the final answer: what is 15% of 200?"})
        assert r5.status_code == 200
        a5 = r5.json()["data"]["answer"]
        assert "30" in a5 and len(a5) <= 260, f"Direct-answer-only too verbose ({len(a5)} chars): {a5}"

        print("ALL INTENT & ADAPTIVE LENGTH REGRESSION TESTS PASSED (Unit + 5/5 E2E checks)!")
    finally:
        if col_id:
            try:
                client.delete(f"/collections/{col_id}")
            except Exception:
                pass
        try:
            client.delete(f"/documents/{doc_name}")
        except Exception:
            pass
        for sid in sessions:
            try:
                client.delete(f"/history/{sid}")
            except Exception:
                pass


if __name__ == "__main__":
    test_intent_mode_classification()
    run_e2e_intent_tests()
