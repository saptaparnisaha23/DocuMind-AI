"""
RAGAS-Style Evaluation & Baseline vs. Multi-Hop RAG Comparison Suite.
Measures Context Precision, Context Recall, Faithfulness, Answer Relevancy,
Citation Correctness, Retrieval Latency, and Total Latency on a reusable
multi-domain test dataset.
"""
import re
import time

from app.retrieve import retrieve_chunks
from app.chatbot import ask_question, classify_and_decompose_query


EVAL_DATASET = [
    {
        "id": "simple_factual",
        "category": "Simple Factual",
        "question": "What is Degree of Operating Leverage (DOL)?",
        "document": "Unit4_Risk_Return_Leverage (1).pdf",
        "documents": None,
        "expected_terms": ["operating leverage", "contribution", "ebit", "fixed"],
        "expected_docs": {"Unit4_Risk_Return_Leverage (1).pdf"},
    },
    {
        "id": "multi_hop_analytical",
        "category": "Multi-Hop Analytical",
        "question": "How does Operating Leverage differ from Financial Leverage, and how are DOL and DFL combined into DCL?",
        "document": "Unit4_Risk_Return_Leverage (1).pdf",
        "documents": None,
        "expected_terms": ["operating leverage", "financial leverage", "dol", "dfl", "dcl", "ebit", "ebt"],
        "expected_docs": {"Unit4_Risk_Return_Leverage (1).pdf"},
    },
    {
        "id": "multi_passage_code_ml",
        "category": "Multi-Passage Technical",
        "question": "How does Trainer fine-tuning work, and how many training steps per epoch are needed for 1000 samples with batch size 16?",
        "document": "Hugging Face Exam Notes.pdf",
        "documents": None,
        "expected_terms": ["trainer", "trainingarguments", "63", "drop_last", "epoch"],
        "expected_docs": {"Hugging Face Exam Notes.pdf"},
    },
    {
        "id": "numerical_table",
        "category": "Table & Numerical",
        "question": "A can complete a task in 12 days and B in 18 days. How many days will they take working together?",
        "document": "Aptitude_Formula_Sheet.pdf",
        "documents": None,
        "expected_terms": ["7.2", "36", "xy", "12", "18"],
        "expected_docs": {"Aptitude_Formula_Sheet.pdf"},
    },
    {
        "id": "cross_document_compare",
        "category": "Cross-Document Comparison",
        "question": "Compare the focus and problem-solving methods of Aptitude_Formula_Sheet.pdf and 5 Syllogism (1).pptx.",
        "document": None,
        "documents": ["Aptitude_Formula_Sheet.pdf", "5 Syllogism (1).pptx"],
        "expected_terms": ["formula", "syllogism", "venn", "difference"],
        "expected_docs": {"Aptitude_Formula_Sheet.pdf", "5 Syllogism (1).pptx"},
    },
    {
        "id": "insufficient_evidence",
        "category": "Insufficient Evidence (Case C)",
        "question": "What is the capital of France and why is it historically significant?",
        "document": "Aptitude_Formula_Sheet.pdf",
        "documents": None,
        "expected_terms": ["paris", "general knowledge"],
        "expected_docs": set(),
    },
]


def _score_context_precision(chunks: list[str], expected_terms: list[str]) -> float:
    if not chunks or not expected_terms:
        return 1.0 if not expected_terms and not chunks else 0.0
    relevant = 0
    for c in chunks:
        low = c.lower()
        if any(t in low for t in expected_terms):
            relevant += 1
    return round(relevant / len(chunks), 3)


def _score_context_recall(chunks: list[str], expected_terms: list[str]) -> float:
    if not expected_terms:
        return 1.0
    joined = " ".join(chunks).lower()
    hits = sum(1 for t in expected_terms if t in joined)
    return round(hits / len(expected_terms), 3)


def _score_answer_relevancy(answer: str, expected_terms: list[str]) -> float:
    if not answer or not expected_terms:
        return 0.0
    low = answer.lower()
    hits = sum(1 for t in expected_terms if t in low)
    return round(hits / len(expected_terms), 3)


def _score_faithfulness(answer: str, chunks: list[str], expects_no_doc: bool) -> float:
    if not answer:
        return 0.0
    if expects_no_doc:
        low = answer.lower()
        return 1.0 if ("general knowledge" in low or "not" in low) else 0.5
    if not chunks:
        return 0.0
    chunk_words = set(re.findall(r"[a-z0-9]{4,}", " ".join(chunks).lower()))
    sentences = [s.strip() for s in re.split(r"[.!?]\s+", answer) if len(s.strip()) > 20]
    if not sentences:
        return 1.0
    supported = 0
    for s in sentences:
        s_words = set(re.findall(r"[a-z0-9]{4,}", s.lower()))
        if not s_words or len(s_words & chunk_words) >= 2:
            supported += 1
    return round(supported / len(sentences), 3)


def run_ragas_comparison():
    print("\n=== DocuMind-AI RAGAS Evaluation: Baseline Single-Hop vs. Multi-Hop RAG ===\n")
    baseline_metrics = []
    multihop_metrics = []

    for item in EVAL_DATASET:
        q = item["question"]
        doc = item["document"]
        docs = item["documents"]
        exp_terms = item["expected_terms"]
        exp_docs = item["expected_docs"]
        expects_no_doc = len(exp_docs) == 0

        # 1. Baseline Single-Hop Retrieval Only (top_k=4)
        t_b0 = time.time()
        b_res = retrieve_chunks(question=q, top_k=4, document=doc, documents=docs)
        b_lat = round((time.time() - t_b0) * 1000, 1)
        b_chunks = b_res.get("documents", [[]])[0]
        b_prec = 1.0 if expects_no_doc and not b_chunks else _score_context_precision(b_chunks, exp_terms)
        b_rec = 1.0 if expects_no_doc else _score_context_recall(b_chunks, exp_terms)
        baseline_metrics.append({"id": item["id"], "prec": b_prec, "rec": b_rec, "lat_ms": b_lat})

        # 2. Upgraded Multi-Hop RAG End-to-End
        mode, subqs = classify_and_decompose_query(q, q, "comparison" if docs else "general", "New Topic")
        t_m0 = time.time()
        m_res = ask_question(
            session_id=f"ragas_{item['id']}_{int(time.time())}",
            question=q,
            document=doc,
            documents=docs,
        )
        m_lat = round((time.time() - t_m0) * 1000, 1)

        ans = m_res.get("answer", "")
        sources = m_res.get("sources", [])
        dbg = m_res.get("debug") or {}
        m_chunks = [c.get("chunk_text", "") for c in dbg.get("retrieved_chunks", [])]
        cited_docs = {s.get("document") for s in sources if s.get("document")}

        m_prec = 1.0 if (expects_no_doc and len(sources) == 0) else _score_context_precision(m_chunks, exp_terms)
        m_rec = 1.0 if expects_no_doc else _score_context_recall(m_chunks, exp_terms)
        m_rel = _score_answer_relevancy(ans, exp_terms)
        m_faith = _score_faithfulness(ans, m_chunks, expects_no_doc)
        if expects_no_doc:
            cite_ok = 1.0 if len(sources) == 0 else 0.0
        else:
            cite_ok = 1.0 if (cited_docs and exp_docs.issubset(cited_docs)) else (0.5 if cited_docs & exp_docs else 0.0)

        multihop_metrics.append({
            "id": item["id"],
            "category": item["category"],
            "mode": mode,
            "subqs": len(subqs),
            "prec": m_prec,
            "rec": m_rec,
            "faith": m_faith,
            "rel": m_rel,
            "cite": cite_ok,
            "lat_ms": m_lat,
        })
        print(
            f"[{item['category']}] mode={mode} ({len(subqs)} subq) | "
            f"Base(P={b_prec:.2f}, R={b_rec:.2f}) -> MultiHop(P={m_prec:.2f}, R={m_rec:.2f}, "
            f"Faith={m_faith:.2f}, Rel={m_rel:.2f}, Cite={cite_ok:.2f}) | {m_lat}ms"
        )

    def _avg(lst, key):
        return round(sum(x[key] for x in lst) / max(1, len(lst)), 3)

    print("\n--- Aggregate Comparison ---")
    print(f"Baseline Single-Hop : Context Precision={_avg(baseline_metrics, 'prec'):.3f} | Context Recall={_avg(baseline_metrics, 'rec'):.3f} | Avg Retrieval Latency={_avg(baseline_metrics, 'lat_ms'):.1f}ms")
    print(
        f"Upgraded Multi-Hop  : Context Precision={_avg(multihop_metrics, 'prec'):.3f} | "
        f"Context Recall={_avg(multihop_metrics, 'rec'):.3f} | "
        f"Faithfulness={_avg(multihop_metrics, 'faith'):.3f} | "
        f"Answer Relevancy={_avg(multihop_metrics, 'rel'):.3f} | "
        f"Citation Correctness={_avg(multihop_metrics, 'cite'):.3f} | "
        f"Avg Total Latency={_avg(multihop_metrics, 'lat_ms'):.1f}ms"
    )
    assert _avg(multihop_metrics, "faith") >= 0.75, "Faithfulness below threshold"
    assert _avg(multihop_metrics, "cite") >= 0.85, "Citation correctness below threshold"
    print("\nRAGAS Evaluation Completed Successfully!\n")


if __name__ == "__main__":
    run_ragas_comparison()
