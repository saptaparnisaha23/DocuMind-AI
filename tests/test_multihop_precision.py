"""Regression tests for Multi-Hop Reasoning Accuracy, Technical Precision,
Numerical Sufficiency, Citation Quality, and General Knowledge Boundaries.
"""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.chatbot import classify_and_decompose_query
from app.database import initialize_database


def test_query_decomposition():
    mode1, subs1 = classify_and_decompose_query(
        "Explain the difference between masked self-attention and cross-attention?",
        "difference between masked self-attention and cross-attention",
        "comparison",
        "New Topic",
    )
    assert mode1 == "comparative" and len(subs1) >= 2, f"Expected comparative decomposition, got {mode1}, {subs1}"

    mode2, subs2 = classify_and_decompose_query(
        "How does parallel decoder training work, and why is inference autoregressive?",
        "how does parallel decoder training work, and why is inference autoregressive",
        "explanation",
        "New Topic",
    )
    assert mode2 in ("multi_hop", "analytical") and len(subs2) >= 2, f"Expected multi-hop split, got {mode2}, {subs2}"
    print("UNIT CHECKS PASSED: multi-hop & comparative query decomposition OK.")


def run_e2e_precision_tests():
    initialize_database.cache_clear()
    initialize_database()
    client = TestClient(app)
    tag = uuid.uuid4().hex[:8]

    # Multi-page technical notes (4 distinct sections ingested as separate pages via PDF/MD or chunked)
    # Using a multi-page Markdown/Text upload or multiple page-tagged docs inside a collection
    doc_name = f"transformer_notes_{tag}.md"
    doc_text = (
        "# Page 1: Transformer Training vs Inference\n\n"
        "During Transformer decoder training, teacher forcing feeds the entire target sequence at once, "
        "allowing parallel computation across all token positions using a causal look-ahead mask.\n"
        "In contrast, during Transformer inference, tokens must be generated sequentially one step at a time "
        "in an autoregressive loop because each new token depends on previously generated tokens.\n\n"
        "# Page 2: Attention Mechanisms & Scaling\n\n"
        "Encoder self-attention allows every token to attend to all positions bidirectionally. "
        "Decoder masked self-attention restricts each position to attend only to earlier positions. "
        "Cross-attention lets decoder queries attend to encoder key-value hidden states.\n"
        "Raw attention scores (Q dot K^T) are scaled by 1 / sqrt(d_k) to prevent large dot products "
        "from pushing softmax into regions with tiny gradients, before applying softmax over all keys.\n\n"
        "# Page 3: Pretraining, Fine-Tuning & LoRA\n\n"
        "BERT pretraining uses Masked Language Modeling (MLM) and Next Sentence Prediction (NSP) on unlabeled corpora. "
        "Downstream fine-tuning adapts the pretrained encoder to labeled tasks: full fine-tuning updates all model weights, "
        "head-only fine-tuning freezes the backbone and updates only the classification head, while LoRA freezes base weights "
        "and injects trainable low-rank adapter matrices into attention projections.\n"
    )

    col_id = None
    sessions = []

    try:
        r_col = client.post(
            "/collections",
            json={"name": f"Precision Test {tag}", "description": "Multi-hop precision test"},
        )
        assert r_col.status_code == 200, r_col.text
        col_id = r_col.json()["collection"]["id"]

        r_up = client.post(
            f"/collections/{col_id}/upload",
            files={"files": (doc_name, io.BytesIO(doc_text.encode("utf-8")), "text/markdown")},
        )
        assert r_up.status_code == 200, f"Upload failed: {r_up.text}"

        # 1. Parallel training vs sequential inference
        s1 = f"prec_s1_{tag}"
        sessions.append(s1)
        r1 = client.post(
            "/ask",
            json={
                "session_id": s1,
                "collection_id": col_id,
                "question": "Explain the difference between parallel masked decoder training and autoregressive token generation during inference.",
            },
        )
        assert r1.status_code == 200, r1.text
        d1 = r1.json()["data"]
        a1 = d1["answer"].lower()
        assert "parallel" in a1 and ("autoregressive" in a1 or "sequential" in a1), f"Conflated training/inference: {a1}"
        assert any(s.get("document_name") == doc_name for s in d1.get("sources", []))

        # 2. Masked self-attention vs cross-attention
        s2 = f"prec_s2_{tag}"
        sessions.append(s2)
        r2 = client.post(
            "/ask",
            json={
                "session_id": s2,
                "collection_id": col_id,
                "question": "Compare decoder masked self-attention versus cross-attention.",
            },
        )
        assert r2.status_code == 200, r2.text
        a2 = r2.json()["data"]["answer"].lower()
        assert "masked" in a2 and "cross-attention" in a2 and "encoder" in a2, f"Missing distinction: {a2}"

        # 3. LoRA vs full fine-tuning + BERT pretraining
        s3 = f"prec_s3_{tag}"
        sessions.append(s3)
        r3 = client.post(
            "/ask",
            json={
                "session_id": s3,
                "collection_id": col_id,
                "question": "How does BERT pretraining differ from downstream fine-tuning, and how does LoRA differ from full fine-tuning?",
            },
        )
        assert r3.status_code == 200, r3.text
        a3 = r3.json()["data"]["answer"].lower()
        assert ("mlm" in a3 or "masked language" in a3) and "lora" in a3 and ("low-rank" in a3 or "adapter" in a3), f"Missing multi-hop details: {a3}"

        # 4. Numerical insufficiency trap: single scaled attention score -> cannot compute full softmax distribution
        s4 = f"prec_s4_{tag}"
        sessions.append(s4)
        r4 = client.post(
            "/ask",
            json={
                "session_id": s4,
                "collection_id": col_id,
                "question": "Given a single raw attention score of 8 with d_k = 64, calculate the scaled attention score and the complete softmax probability distribution.",
            },
        )
        assert r4.status_code == 200, r4.text
        a4 = r4.json()["data"]["answer"].lower()
        assert ("1" in a4 or "1.0" in a4) and any(
            p in a4 for p in ("cannot", "missing", "other", "all", "insufficient", "need", "only one")
        ), f"Failed numerical insufficiency check: {a4}"

        # 5. Out-of-document general knowledge question (must disclose docs don't contain it & 0 doc citations)
        s5 = f"prec_s5_{tag}"
        sessions.append(s5)
        r5 = client.post(
            "/ask",
            json={
                "session_id": s5,
                "collection_id": col_id,
                "question": "What is the boiling point of pure water at standard atmospheric pressure?",
            },
        )
        assert r5.status_code == 200, r5.text
        d5 = r5.json()["data"]
        a5 = d5["answer"].lower()
        assert "100" in a5, f"Missing general knowledge answer: {a5}"
        assert len(d5.get("sources", [])) == 0, f"Fabricated sources on out-of-scope query: {d5['sources']}"

        print("ALL MULTI-HOP PRECISION REGRESSION TESTS PASSED (Unit + 5/5 E2E checks)!")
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
    test_query_decomposition()
    run_e2e_precision_tests()
