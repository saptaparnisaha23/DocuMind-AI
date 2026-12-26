"""
Automated Self-Testing & Evaluation Suite for DocuMind-AI Analyze & Compare.
Creates isolated synthetic test document pairs in ChromaDB, runs all 5 analysis
modes + mode-isolation + negative/edge-case tests, evaluates deterministic fact
coverage, citation correctness, and RAGAS-style metrics, and cleans up afterwards.
"""
import re
import time
from app.embed import store_chunks_batch
from app.retrieve import get_chroma_collection
from app.chatbot import ask_question

SYNTHETIC_DOCS = {
    # TEST SET A: Machine Learning Comparison
    "__test_ml_trad.pdf": {
        "doc_id": "syn_ml_trad",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Traditional Machine Learning",
                "text": (
                    "Traditional machine learning focuses on supervised tasks such as classification and regression. "
                    "It relies heavily on manual feature engineering, where domain experts design hand-crafted features "
                    "before training models."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Algorithms, Applications & Limitations",
                "text": (
                    "Common traditional ML algorithms include decision trees, random forests, and support vector machines. "
                    "Applications include tabular credit scoring and medical risk prediction. Key limitations include "
                    "struggling with unstructured raw image or text data without extensive manual feature engineering."
                ),
            },
        ],
    },
    "__test_ml_dl.pdf": {
        "doc_id": "syn_ml_dl",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Deep Learning & Representation Learning",
                "text": (
                    "Deep learning uses multi-layer neural networks to perform automatic representation learning and "
                    "automatic feature extraction directly from raw inputs without manual feature engineering."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Architectures, Applications & Computational Limits",
                "text": (
                    "Core architectures include CNNs for vision, RNNs for sequences, and transformers for language and vision. "
                    "Applications include autonomous driving and machine translation. Computational limitations include "
                    "requiring large labeled datasets, high GPU compute, and longer training times."
                ),
            },
        ],
    },
    # TEST SET B: Similarity & Difference
    "__test_sup_cls.pdf": {
        "doc_id": "syn_sup_cls",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Supervised Classification",
                "text": (
                    "Classification is a supervised learning approach that uses labelled training data to learn a mapping "
                    "from inputs to discrete categories. A classic example of classification is spam detection."
                ),
            }
        ],
    },
    "__test_sup_reg.pdf": {
        "doc_id": "syn_sup_reg",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Supervised Regression",
                "text": (
                    "Regression is a supervised learning approach that uses labelled training data to predict "
                    "continuous numerical values. A classic example of regression is house-price prediction."
                ),
            }
        ],
    },
    # TEST SET C: Contradiction Detection
    "__test_cfg_a.pdf": {
        "doc_id": "syn_cfg_a",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Training Hyperparameters A",
                "text": (
                    "Model Training Specification A: Recommended batch size: 32. "
                    "Learning rate: 0.001. Training epochs: 10."
                ),
            }
        ],
    },
    "__test_cfg_b.pdf": {
        "doc_id": "syn_cfg_b",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Training Hyperparameters B",
                "text": (
                    "Model Training Specification B: Recommended batch size: 64. "
                    "Learning rate: 0.001. Training epochs: 10."
                ),
            }
        ],
    },
    # TEST SET D: Research Analysis
    "__test_res_cnn.pdf": {
        "doc_id": "syn_res_cnn",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "CNN Image Classification Setup",
                "text": (
                    "Objective: Evaluate a CNN-based image classification approach using ResNet-50 on the CIFAR-100 dataset. "
                    "Experimental setup: 50,000 training images, 200 epochs, SGD optimizer, 25.6 million parameters."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "CNN Results & Limitations",
                "text": (
                    "Results: ResNet-50 achieved 78.4% top-1 accuracy on CIFAR-100. "
                    "Limitation: Localized convolutional receptive fields struggle to model long-range global spatial dependencies."
                ),
            },
        ],
    },
    "__test_res_vit.pdf": {
        "doc_id": "syn_res_vit",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Transformer Image Classification Setup",
                "text": (
                    "Objective: Evaluate a transformer-based image classification approach using ViT-B/16 on the CIFAR-100 dataset. "
                    "Experimental setup: Pre-trained on ImageNet-21k, fine-tuned with AdamW, 86 million parameters."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "ViT Results & Limitations",
                "text": (
                    "Results: ViT-B/16 achieved 81.2% top-1 accuracy on CIFAR-100, outperforming CNN baselines when pre-trained. "
                    "Limitation: Requires large-scale pre-training data and significantly higher GPU memory and compute."
                ),
            },
        ],
    },
    # TEST SET E: Version Comparison
    "__test_ver_old.pdf": {
        "doc_id": "syn_ver_old",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Project Charter v1",
                "text": (
                    "Project Charter (Old Version): Project deadline: 15 March. "
                    "Budget: ₹5 lakh. Number of milestones: 3. Project owner: Team A."
                ),
            }
        ],
    },
    "__test_ver_new.pdf": {
        "doc_id": "syn_ver_new",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Project Charter v2",
                "text": (
                    "Project Charter (New Version): Project deadline: 30 March. "
                    "Budget: ₹6 lakh. Number of milestones: 4. Project owner: Team A."
                ),
            },
            {
                "page": 2,
                "chunk": 1,
                "section_heading": "Risk Management",
                "text": (
                    "Risk Management: Added formal risk register, weekly mitigation reviews, and escalation thresholds."
                ),
            },
        ],
    },
}


def setup_synthetic_corpus():
    coll = get_chroma_collection()
    cleanup_synthetic_corpus()
    for doc_name, info in SYNTHETIC_DOCS.items():
        items = []
        for c in info["chunks"]:
            items.append({
                "text": c["text"],
                "page": c["page"],
                "slide": 0,
                "chunk": c["chunk"],
                "start_char": 0,
                "end_char": len(c["text"]),
                "section_heading": c["section_heading"],
            })
        store_chunks_batch(
            chunk_items=items,
            source_name=doc_name,
            document_id=info["doc_id"],
            extension=".pdf",
        )
    print(f"[Setup] Indexed {len(SYNTHETIC_DOCS)} synthetic test documents.")


def cleanup_synthetic_corpus():
    coll = get_chroma_collection()
    for doc_name in SYNTHETIC_DOCS.keys():
        try:
            coll.delete(where={"document": doc_name})
        except Exception:
            pass


def _word_set(text: str) -> set[str]:
    return set(re.findall(r"[a-z0-9]{3,}", text.lower()))


def _jaccard(a: str, b: str) -> float:
    wa, wb = _word_set(a), _word_set(b)
    if not wa or not wb:
        return 0.0
    return round(len(wa & wb) / len(wa | wb), 3)


def _evaluate_case(
    test_id: str,
    mode: str | None,
    question: str,
    docs: list[str],
    expected_all: list[str],
    expected_any: list[str] | None = None,
    forbidden: list[str] | None = None,
    expect_zero_sources: bool = False,
    allow_partial_sources: bool = False,
    session_id: str | None = None,
) -> dict:
    t0 = time.time()
    res = ask_question(
        session_id=session_id or f"cmp_eval_{test_id}_{int(time.time())}",
        question=question,
        documents=docs,
        analysis_mode=mode,
    )
    lat_ms = round((time.time() - t0) * 1000, 1)
    ans = res.get("answer", "")
    low = ans.lower()
    sources = res.get("sources", [])
    cited_docs = {s.get("document") for s in sources if s.get("document")}

    missing = [term for term in expected_all if term.lower() not in low]
    any_ok = True if not expected_any else any(term.lower() in low for term in expected_any)
    forbid_hits = [term for term in (forbidden or []) if term.lower() in low]

    if expect_zero_sources:
        cite_ok = len(sources) == 0
    elif allow_partial_sources:
        cite_ok = all(d in docs for d in cited_docs)
    else:
        cite_ok = bool(cited_docs) and all(d in docs for d in cited_docs) and len(cited_docs) >= min(2, len(docs))

    completeness = round((len(expected_all) - len(missing)) / max(1, len(expected_all)), 3)
    passed = (len(missing) == 0) and any_ok and (len(forbid_hits) == 0) and cite_ok

    reasons = []
    if missing:
        reasons.append(f"Missing expected: {missing}")
    if not any_ok:
        reasons.append(f"None of expected_any matched: {expected_any}")
    if forbid_hits:
        reasons.append(f"Forbidden terms appeared: {forbid_hits}")
    if not cite_ok:
        reasons.append(f"Citation mismatch: got {sorted(cited_docs)}, expected subset of {docs}")

    return {
        "test_id": test_id,
        "mode": mode or "default",
        "answer": ans,
        "sources": sources,
        "completeness": completeness,
        "cite_ok": cite_ok,
        "lat_ms": lat_ms,
        "passed": passed,
        "reason": "; ".join(reasons) if reasons else "OK",
    }


def run_suite():
    setup_synthetic_corpus()
    results = []
    try:
        print("\n=== PART 3: Mode-Specific Tests (Modes 1–5) ===")
        results.append(_evaluate_case(
            test_id="M1_Comprehensive_ML",
            mode="comprehensive",
            question="Compare these two documents comprehensively. Explain their major similarities, differences, strengths, limitations and applications.",
            docs=["__test_ml_trad.pdf", "__test_ml_dl.pdf"],
            expected_all=["decision trees", "manual feature", "neural networks", "representation", "cnn", "transformer"],
        ))
        results.append(_evaluate_case(
            test_id="M2_Sim_Diff",
            mode="similarities_differences",
            question="Identify the similarities and differences between these documents. Highlight information that is unique to each document.",
            docs=["__test_sup_cls.pdf", "__test_sup_reg.pdf"],
            expected_all=["supervised", "labelled", "discrete", "continuous", "spam", "house-price"],
        ))
        results.append(_evaluate_case(
            test_id="M3_Contradiction",
            mode="contradictions",
            question="Identify all contradictions between these documents. Explain the conflicting statements and provide supporting citations.",
            docs=["__test_cfg_a.pdf", "__test_cfg_b.pdf"],
            expected_all=["32", "64", "0.001", "10", "batch size"],
        ))
        results.append(_evaluate_case(
            test_id="M4_Research_Deep",
            mode="research_deep",
            question="Analyse these research documents in depth. Compare their methodologies, experimental findings, limitations and the relationships between their results.",
            docs=["__test_res_cnn.pdf", "__test_res_vit.pdf"],
            expected_all=["resnet-50", "vit-b/16", "78.4", "81.2", "cifar-100"],
        ))
        results.append(_evaluate_case(
            test_id="M5_Version_Diff",
            mode="version_comparison",
            question="Compare the old and new versions. Explain all additions, deletions, modifications and unchanged information.",
            docs=["__test_ver_old.pdf", "__test_ver_new.pdf"],
            expected_all=["15 march", "30 march", "5", "6", "risk management", "team a"],
        ))

        print("\n=== PART 4: Mode Isolation Test (Same Pair Across All 5 Modes) ===")
        iso_outputs = {}
        for m in ("comprehensive", "similarities_differences", "contradictions", "research_deep", "version_comparison"):
            r = ask_question(
                session_id=f"iso_{m}_{int(time.time())}",
                question="Analyze these two documents.",
                documents=["__test_ml_trad.pdf", "__test_ml_dl.pdf"],
                analysis_mode=m,
            )
            iso_outputs[m] = r.get("answer", "")
        max_sim = 0.0
        for i, m1 in enumerate(iso_outputs):
            for m2 in list(iso_outputs.keys())[i + 1 :]:
                sim = _jaccard(iso_outputs[m1], iso_outputs[m2])
                if sim > max_sim:
                    max_sim = sim
        iso_passed = max_sim < 0.85 and all(len(v) > 120 for v in iso_outputs.values())
        results.append({
            "test_id": "PART4_Mode_Isolation",
            "mode": "all_5_modes",
            "answer": f"max_pairwise_jaccard={max_sim}",
            "sources": [],
            "completeness": 1.0 if iso_passed else 0.0,
            "cite_ok": True,
            "lat_ms": 0.0,
            "passed": iso_passed,
            "reason": "OK" if iso_passed else f"Modes too similar (max_jaccard={max_sim})",
        })

        print("\n=== PART 5: Negative & Edge-Case Tests ===")
        results.append(_evaluate_case(
            test_id="NEG1_Missing_Info",
            mode="comprehensive",
            question="Compare the Kubernetes deployment YAML and Docker Compose ports in these documents.",
            docs=["__test_cfg_a.pdf", "__test_cfg_b.pdf"],
            expected_all=[],
            expected_any=["not", "no information", "does not", "missing", "absent", "cannot"],
            expect_zero_sources=True,
        ))
        results.append(_evaluate_case(
            test_id="NEG2_No_Contradiction_Unrelated_Version",
            mode="version_comparison",
            question="Compare these two documents as versions.",
            docs=["__test_cfg_a.pdf", "__test_res_cnn.pdf"],
            expected_all=[],
            expected_any=["not versions", "unrelated", "different", "not appear to be", "limitation"],
            allow_partial_sources=True,
        ))
        results.append(_evaluate_case(
            test_id="EDGE_Three_Docs",
            mode="comprehensive",
            question="Compare traditional ML, deep learning, and ViT image classification.",
            docs=["__test_ml_trad.pdf", "__test_ml_dl.pdf", "__test_res_vit.pdf"],
            expected_all=["decision trees", "neural networks", "vit-b/16"],
        ))

        # Print Structured Report
        print("\n================ ANALYZE & COMPARE EVALUATION REPORT ================")
        passed_count = 0
        for r in results:
            status = "PASS" if r["passed"] else "FAIL"
            if r["passed"]:
                passed_count += 1
            print(
                f"[{status}] {r['test_id']} | mode={r['mode']} | "
                f"comp={r['completeness']:.2f} | cite_ok={r['cite_ok']} | {r['lat_ms']}ms | {r['reason']}"
            )
        print(f"Summary: {passed_count}/{len(results)} tests passed.\n")
        assert passed_count == len(results), f"{len(results) - passed_count} test(s) failed!"
    finally:
        cleanup_synthetic_corpus()
        print("[Cleanup] Removed synthetic test documents from ChromaDB.")


if __name__ == "__main__":
    run_suite()
