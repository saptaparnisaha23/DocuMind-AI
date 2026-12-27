"""Generalized Multi-Domain RAG Evaluation & Regression Suite (Phase 10 & 12).

Evaluates across unseen domains (Finance, Machine Learning, Physics/Mechanics)
with deterministic checks for:
- Synonym/semantic retrieval (without exact keyword overlap)
- Multi-hop comparative & causal synthesis
- Numerical step-by-step calculation + units
- Numerical insufficiency detection
- Out-of-scope general-knowledge boundary (0 fabricated citations)
"""
import io
import os
import sys
import uuid

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from fastapi.testclient import TestClient

from app.api import app
from app.database import initialize_database


def run_global_evaluation():
    initialize_database.cache_clear()
    initialize_database()
    client = TestClient(app)
    tag = uuid.uuid4().hex[:8]

    docs = {
        f"eval_finance_{tag}.txt": (
            "Corporate Finance & Time Value Notes\n"
            "An Annuity Due is a sequence of equal cash flows where payments are made at the beginning of each period "
            "(for example, rent or lease payments due upfront). Because each payment compounds one extra period, "
            "its future value equals Ordinary Annuity FV multiplied by (1 + r).\n"
            "For an Ordinary Annuity with payment P, rate r, and n periods: FV = P * [((1 + r)^n - 1) / r].\n"
            "Cylinder storage tank reference is not part of finance notes.\n"
        ),
        f"eval_ml_{tag}.txt": (
            "Regularization in Linear Models\n"
            "Regularization prevents overfitting by adding a complexity penalty to the loss function, shrinking large weights.\n"
            "Ridge Regression (L2 penalty) adds lambda * sum(w_j^2), shrinking coefficients smoothly toward zero without setting them exactly to zero.\n"
            "Lasso Regression (L1 penalty) adds lambda * sum(|w_j|), which can drive weak feature coefficients to exactly zero and perform automatic feature selection.\n"
        ),
        f"eval_physics_{tag}.txt": (
            "Kinematics & Geometry Quick Sheet\n"
            "Distance travelled at constant speed: d = v * t. Convert km/h to m/s by multiplying by 5/18.\n"
            "Volume of a right circular cylinder: V = pi * r^2 * h, where r is radius and h is height.\n"
        ),
    }

    col_id = None
    sessions = []
    results = []

    try:
        r_col = client.post(
            "/collections",
            json={"name": f"Global Eval {tag}", "description": "Multi-domain RAG evaluation"},
        )
        assert r_col.status_code == 200, r_col.text
        col_id = r_col.json()["collection"]["id"]

        for fname, content in docs.items():
            r_up = client.post(
                f"/collections/{col_id}/upload",
                files={"files": (fname, io.BytesIO(content.encode("utf-8")), "text/plain")},
            )
            assert r_up.status_code == 200, f"Upload {fname} failed: {r_up.text}"

        # 1. Synonym / Semantic Retrieval (without saying "annuity due")
        s1 = f"ge_s1_{tag}"
        sessions.append(s1)
        r1 = client.post(
            "/ask",
            json={
                "session_id": s1,
                "collection_id": col_id,
                "question": "What financial term describes equal payments made at the beginning of every period, and how does its future value differ from an ordinary annuity?",
            },
        )
        assert r1.status_code == 200
        d1 = r1.json()["data"]
        a1 = d1["answer"].lower()
        ok1 = "annuity due" in a1 and "(1 + r)" in a1.replace(" ", "").lower().replace("r", "r") or "extra period" in a1
        src1 = [s.get("document_name") for s in d1.get("sources", [])]
        assert ok1 and f"eval_finance_{tag}.txt" in src1, f"Synonym retrieval failed: {a1} | {src1}"
        results.append(("Synonym Semantic Retrieval", "PASS"))

        # 2. Multi-Hop Comparative & Causal Synthesis
        s2 = f"ge_s2_{tag}"
        sessions.append(s2)
        r2 = client.post(
            "/ask",
            json={
                "session_id": s2,
                "collection_id": col_id,
                "question": "Explain how regularization helps prevent overfitting and compare Ridge and Lasso in terms of their penalty functions and feature selection.",
            },
        )
        assert r2.status_code == 200
        d2 = r2.json()["data"]
        a2 = d2["answer"].lower()
        ok2 = (
            "overfitting" in a2
            and ("l2" in a2 or "squared" in a2 or "w_j" in a2)
            and ("l1" in a2 or "absolute" in a2)
            and "feature selection" in a2
        )
        assert ok2, f"Multi-hop ML comparison incomplete: {a2}"
        results.append(("Multi-Hop ML Synthesis", "PASS"))

        # 3. Numerical Calculation with Unit Conversion
        s3 = f"ge_s3_{tag}"
        sessions.append(s3)
        r3 = client.post(
            "/ask",
            json={
                "session_id": s3,
                "collection_id": col_id,
                "question": "Using the kinematics formula in the document, if a vehicle moves at 72 km/h for 15 seconds, what distance does it cover in meters?",
            },
        )
        assert r3.status_code == 200
        d3 = r3.json()["data"]
        a3 = d3["answer"].lower()
        assert "300" in a3 and ("m" in a3 or "meter" in a3), f"Numerical calc failed (expected 300 m): {a3}"
        results.append(("Numerical Calc + Unit Conversion", "PASS"))

        # 4. Numerical Insufficiency Trap
        s4 = f"ge_s4_{tag}"
        sessions.append(s4)
        r4 = client.post(
            "/ask",
            json={
                "session_id": s4,
                "collection_id": col_id,
                "question": "Given only radius r = 5 cm, calculate the exact volume of the cylinder.",
            },
        )
        assert r4.status_code == 200
        a4 = r4.json()["data"]["answer"].lower()
        assert "height" in a4 and any(
            p in a4 for p in ("missing", "cannot", "not provided", "need", "insufficient", "unknown")
        ), f"Failed numerical insufficiency check: {a4}"
        results.append(("Numerical Insufficiency Detection", "PASS"))

        # 5. Genuinely Absent Information
        s5 = f"ge_s5_{tag}"
        sessions.append(s5)
        r5 = client.post(
            "/ask",
            json={
                "session_id": s5,
                "collection_id": col_id,
                "question": "Who won the 1998 FIFA World Cup?",
            },
        )
        assert r5.status_code == 200
        d5 = r5.json()["data"]
        assert len(d5.get("sources", [])) == 0, f"Fabricated sources on absent query: {d5['sources']}"
        assert "france" in d5["answer"].lower()
        results.append(("Out-of-Document Disclosure", "PASS"))

        print("\n=== GLOBAL RAG EVALUATION SUMMARY ===")
        for name, status in results:
            print(f"  [PASS] {name}")
        print(f"Total: {len(results)}/{len(results)} checks passed.")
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
    run_global_evaluation()
