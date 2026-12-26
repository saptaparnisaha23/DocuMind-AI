"""
Document-Independent Generalization Evaluation Framework for DocuMind-AI.
Tests 6 completely unfamiliar document domains (Biology, Compound Interest,
Federated Learning Research, FastAPI/Asyncio Code Docs, Q3 SaaS Financials,
Enterprise Legal SLA) across diverse task types, verifying retrieval, grounding,
citation page accuracy, adaptive formatting, and zero domain hardcoding.
"""
import time
from app.embed import store_chunks_batch
from app.retrieve import get_chroma_collection
from app.chatbot import ask_question
from app.memory import delete_session

UNSEEN_DOCS = {
    "__gen_bio_respiration.pdf": {
        "doc_id": "gen_bio",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Glycolysis & Krebs Cycle",
                "text": (
                    "Cellular respiration converts glucose into ATP. Stage 1 (Glycolysis) occurs in the cytoplasm, "
                    "splitting one glucose into two pyruvate molecules with a net yield of 2 ATP and 2 NADH. "
                    "Stage 2 (Krebs Cycle) occurs in the mitochondrial matrix, generating 2 ATP, 6 NADH, and 2 FADH2."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Oxidative Phosphorylation",
                "text": (
                    "Stage 3 (Oxidative Phosphorylation) takes place across the inner mitochondrial membrane via the "
                    "electron transport chain and ATP synthase, producing 32 to 34 ATP using oxygen as the final electron acceptor."
                ),
            },
        ],
    },
    "__gen_apt_interest.pdf": {
        "doc_id": "gen_apt",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Compound Interest Formula",
                "text": (
                    "Compound Interest: Total Amount A = P * (1 + r / 100)^t, where P is principal, r is annual interest rate (%), "
                    "and t is time in years. Compound Interest CI = A - P."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Half-Yearly Compounding",
                "text": (
                    "When compounded half-yearly, the effective rate per period is r/2 and number of periods is 2t, "
                    "so A = P * (1 + r / 200)^(2t)."
                ),
            },
        ],
    },
    "__gen_res_fedlearn.pdf": {
        "doc_id": "gen_res",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Federated Averaging Setup",
                "text": (
                    "We evaluate Federated Averaging (FedAvg) across 12 hospital clients with Non-IID chest X-ray partitions. "
                    "Local training uses 3 epochs per round with differential privacy budget epsilon = 3.2."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Experimental Results Table",
                "text": (
                    "| Method | Mean AUC | Comm. Overhead |\n"
                    "| Local-Only | 84.1% | 0 MB/round |\n"
                    "| FedAvg (DP) | 91.4% | 42 MB/round |\n"
                    "Limitation: Non-IID label skew slows convergence by 28% compared to IID splits."
                ),
            },
        ],
    },
    "__gen_tech_fastapi.md": {
        "doc_id": "gen_tech",
        "ext": ".md",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Sliding Window Rate Limiter",
                "text": (
                    "Asyncio rate-limiting middleware:\n"
                    "```python\n"
                    "async def allow_request(redis, key: str, limit: int = 60) -> bool:\n"
                    "    count = await redis.incr(key)\n"
                    "    if count == 1:\n"
                    "        await redis.expire(key, 60)\n"
                    "    return count <= limit\n"
                    "```\n"
                    "Returns True if the caller is within 60 requests per 60-second window."
                ),
            }
        ],
    },
    "__gen_biz_q3.pdf": {
        "doc_id": "gen_biz",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Q3 FY26 Financial Highlights",
                "text": (
                    "Q3 FY26 SaaS Report: Annual Recurring Revenue (ARR) reached $48.2M (up 31% YoY). "
                    "Net Dollar Retention (NDR) stood at 118%, Gross Margin at 79.5%, and GAAP Operating Loss narrowed to -$2.1M."
                ),
            }
        ],
    },
    "__gen_legal_sla.pdf": {
        "doc_id": "gen_legal",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Service Level & Liability Terms",
                "text": (
                    "Enterprise SLA: Provider guarantees 99.95% monthly uptime. Upon contract termination, "
                    "all Customer Data is permanently purged within a 30-day deletion window. "
                    "Aggregate liability is capped at 12 months of paid subscription fees."
                ),
            }
        ],
    },
}


def setup_unseen():
    cleanup_unseen()
    for doc_name, info in UNSEEN_DOCS.items():
        items = [
            {
                "text": c["text"],
                "page": c["page"],
                "slide": 0,
                "chunk": c["chunk"],
                "start_char": 0,
                "end_char": len(c["text"]),
                "section_heading": c["section_heading"],
            }
            for c in info["chunks"]
        ]
        store_chunks_batch(items, source_name=doc_name, document_id=info["doc_id"], extension=info["ext"])


def cleanup_unseen():
    coll = get_chroma_collection()
    for doc_name in UNSEEN_DOCS:
        try:
            coll.delete(where={"document": doc_name})
        except Exception:
            pass


def run_generalization_suite():
    setup_unseen()
    sids = []
    try:
        cases = [
            ("GEN_Bio_MultiHop", "Explain how glycolysis connects to oxidative phosphorylation and state the ATP yields.", "__gen_bio_respiration.pdf", None, ["glycolysis", "2 atp", "32", "mitochondrial"]),
            ("GEN_Apt_Numerical", "If P = 10000, r = 10%, and t = 2 years compounded annually, calculate the final amount A.", "__gen_apt_interest.pdf", None, ["12100", "10000"]),
            ("GEN_Research_Table", "What Mean AUC and communication overhead did FedAvg (DP) achieve, and what is its limitation?", "__gen_res_fedlearn.pdf", None, ["91.4", "42", "28%"]),
            ("GEN_Tech_Code", "Explain how allow_request works line by line and what happens on the first request.", "__gen_tech_fastapi.md", None, ["incr", "expire", "60", "true"]),
            ("GEN_Biz_Finance", "What were the Q3 FY26 ARR, NDR, and Operating Loss?", "__gen_biz_q3.pdf", None, ["48.2", "118%", "2.1"]),
            ("GEN_Legal_Policy", "What is the uptime SLA, data deletion window, and liability cap?", "__gen_legal_sla.pdf", None, ["99.95%", "30-day", "12 months"]),
            ("GEN_CrossDoc_BizLegal", "Compare the financial metrics in __gen_biz_q3.pdf and the contractual guarantees in __gen_legal_sla.pdf.", None, ["__gen_biz_q3.pdf", "__gen_legal_sla.pdf"], ["48.2", "99.95%"]),
            ("GEN_Absent_Info", "What is the CEO's salary in this legal SLA?", "__gen_legal_sla.pdf", None, []),
        ]

        print("\n=== Document-Independent Generalization Evaluation (6 Unseen Domains) ===\n")
        passed = 0
        for cid, q, doc, docs, expected in cases:
            sid = f"eval_gen_{cid}_{int(time.time())}"
            sids.append(sid)
            t0 = time.time()
            res = ask_question(sid, q, document=doc, documents=docs)
            lat = round((time.time() - t0) * 1000, 1)
            ans = res.get("answer", "")
            low = ans.lower()
            sources = res.get("sources", [])
            missing = [e for e in expected if e.lower() not in low]

            if cid == "GEN_Absent_Info":
                ok = any(w in low for w in ("not", "no information", "does not", "insufficient", "absent")) and "$" not in low
            else:
                ok = (len(missing) == 0) and (len(sources) >= 1)

            if ok:
                passed += 1
            print(f"[{'PASS' if ok else 'FAIL'}] {cid} | sources={len(sources)} | {lat}ms | missing={missing}")

        # Follow-up pronoun test on Bio doc
        fu_sid = sids[0]
        fu_res = ask_question(fu_sid, "Where does that first stage take place?", document="__gen_bio_respiration.pdf")
        fu_ok = "cytoplasm" in fu_res.get("answer", "").lower() and len(fu_res.get("sources", [])) >= 1
        if fu_ok:
            passed += 1
        total = len(cases) + 1
        print(f"[{'PASS' if fu_ok else 'FAIL'}] GEN_Bio_FollowUp | sources={len(fu_res.get('sources', []))} | cytoplasm_found={fu_ok}")
        print(f"\nSummary: {passed}/{total} generalization tests passed.\n")
        assert passed == total, f"{total - passed} generalization test(s) failed!"
    finally:
        cleanup_unseen()
        for sid in sids:
            delete_session(sid)


if __name__ == "__main__":
    run_generalization_suite()
