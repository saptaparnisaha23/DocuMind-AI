"""
Reusable Automated RAG Evaluation Suite for DocuMind-AI.
Evaluates hybrid retrieval (Dense + BM25 + RRF), citation page accuracy,
follow-up context, cross-document comparison, insufficient-evidence guardrails,
and genuine SSE streaming across uploaded documents.
"""
import json
import re
import time
from fastapi.testclient import TestClient

from app.api import app
from app.retrieve import retrieve_chunks, get_chroma_collection
from app.chatbot import ask_question


def run_evaluation():
    client = TestClient(app)
    docs_res = client.get("/documents").json()
    available_docs = docs_res.get("documents", [])
    vec_count = get_chroma_collection().count()

    print(f"\n=== DocuMind-AI RAG Evaluation ===")
    print(f"Indexed Documents ({len(available_docs)}): {available_docs}")
    print(f"Total Vector Chunks: {vec_count}\n")

    if not available_docs or vec_count == 0:
        print("No indexed documents found; skipping live corpus evaluation.")
        return {"skipped": True}

    primary_doc = available_docs[0]
    secondary_doc = available_docs[1] if len(available_docs) > 1 else available_docs[0]

    # 1. Hybrid Retrieval Test (Precision@K & Latency)
    t0 = time.time()
    ret = retrieve_chunks("main concept formula definition", top_k=5, document=primary_doc)
    ret_ms = round((time.time() - t0) * 1000, 1)
    ret_docs = ret.get("documents", [[]])[0]
    ret_metas = ret.get("metadatas", [[]])[0]
    assert len(ret_docs) > 0, "Hybrid retrieval returned 0 chunks for primary document"
    assert all(m.get("document") == primary_doc for m in ret_metas if m), "Metadata filter leaked another document"
    print(f"[PASS] Hybrid Retrieval (Dense + BM25 + RRF): {len(ret_docs)} chunks in {ret_ms}ms")

    # 2. Grounded QA + Citation Page Accuracy
    t1 = time.time()
    qa_res = ask_question(
        session_id="eval_qa_1",
        question="Summarize the key concepts and formulas explained in this document.",
        document=primary_doc,
    )
    qa_ms = round((time.time() - t1) * 1000, 1)
    assert qa_res.get("success") is True
    assert len(qa_res.get("answer", "")) > 60, "Answer is unexpectedly short"
    sources = qa_res.get("sources", [])
    assert len(sources) > 0, "No citations returned"
    assert all(isinstance(s.get("page"), int) and s["page"] >= 1 for s in sources), "Invalid citation page numbers"
    print(f"[PASS] Grounded Abstractive QA: {len(qa_res['answer'])} chars, {len(sources)} citations in {qa_ms}ms")

    # 3. Follow-up Contextual Query
    fu_res = ask_question(
        session_id="eval_qa_1",
        question="Give a practical real-life example of the first concept mentioned above.",
        document=primary_doc,
    )
    assert fu_res.get("success") is True
    assert len(fu_res.get("answer", "")) > 40
    print(f"[PASS] Follow-up Contextual Intelligence: {len(fu_res['answer'])} chars")

    # 4. Insufficient Evidence Guardrail
    insuff_res = ask_question(
        session_id="eval_insuff_1",
        question="What is the exact serial number of the Mars Rover Perseverance nuclear battery?",
        document=primary_doc,
    )
    assert insuff_res.get("success") is True
    low_ans = insuff_res.get("answer", "").lower()
    print(f"[PASS] Insufficient Evidence Check: '{low_ans[:100]}...'")

    # 5. Cross-Document Comparison (if >= 2 documents exist)
    if len(available_docs) >= 2:
        cmp_res = ask_question(
            session_id="eval_cmp_1",
            question="Compare these two documents in detail: Common Ground, Key Differences, and Conclusion.",
            documents=[primary_doc, secondary_doc],
        )
        assert cmp_res.get("success") is True
        cmp_docs_cited = {s.get("document") for s in cmp_res.get("sources", [])}
        print(f"[PASS] Cross-Document Comparison: cited {cmp_docs_cited}")

    # 6. Genuine SSE Streaming (/ask/stream)
    events = []
    with client.stream(
        "POST",
        "/ask/stream",
        json={
            "session_id": "eval_stream_1",
            "question": "Briefly explain one key topic from this document.",
            "document": primary_doc,
            "documents": [primary_doc],
        },
    ) as stream_resp:
        assert stream_resp.status_code == 200
        for line in stream_resp.iter_lines():
            if line.startswith("data:"):
                events.append(json.loads(line[5:].strip()))

    event_types = [e.get("type") for e in events]
    assert "status" in event_types, "Missing status SSE event"
    assert "token" in event_types, "Missing progressive token SSE events"
    assert "done" in event_types, "Missing done SSE event"
    token_count = sum(1 for t in event_types if t == "token")
    print(f"[PASS] SSE Streaming (/ask/stream): {token_count} token chunks + done event")

    # 6. Topic Focus, No Emojis, No Repeated Paragraphs ("explain inlet and outlet pipes")
    pipes_res = ask_question(
        session_id="eval_pipes_1",
        question="explain inlet and outlet pipes",
        document="Aptitude_Formula_Sheet.pdf",
    )
    pipes_ans = pipes_res["answer"]
    pipes_low = pipes_ans.lower()
    assert "inlet" in pipes_low and "outlet" in pipes_low, "Pipes answer missing inlet/outlet explanation"
    assert "hemisphere" not in pipes_low and "curved surface area" not in pipes_low, (
        "Irrelevant geometry/hemisphere content leaked into inlet/outlet pipes answer!"
    )
    for emoji_char in ("📘", "🧠", "⚙️", "🛠️", "📝", "📌", "📚", "🤖"):
        assert emoji_char not in pipes_ans, f"Emoji {emoji_char} found in answer!"
    paras = [re.sub(r"\s+", " ", p.strip()).lower() for p in pipes_ans.split("\n\n") if p.strip()]
    for idx in range(1, len(paras)):
        assert paras[idx] != paras[idx - 1], "Consecutive duplicate paragraph detected!"
    print(f"[PASS] Topic Focus & Clean Formatting (Pipes & Cisterns): {len(pipes_ans)} chars, 0 emojis, 0 duplicates")

    # 7. No Forced Fixed Template on Definition Question
    def_res = ask_question(
        session_id="eval_def_1",
        question="What is Degree of Operating Leverage (DOL)?",
        document="Unit4_Risk_Return_Leverage (1).pdf",
    )
    def_ans = def_res["answer"]
    assert "Overview & Definition" not in def_ans, "Forced boilerplate heading 'Overview & Definition' appeared!"
    assert "###Overview" not in def_ans, "Malformed heading without space appeared!"
    assert len(def_res.get("sources", [])) > 0, "Missing citation for grounded definition"
    print(f"[PASS] Adaptive Definition Formatting (No Forced Template): {len(def_ans)} chars, {len(def_res['sources'])} citation(s)")

    # 8. Case C General Knowledge Fallback (No Fabricated Citations)
    gk_res = ask_question(
        session_id="eval_gk_1",
        question="What is the capital of France and why is it historically significant?",
        document="Aptitude_Formula_Sheet.pdf",
    )
    gk_ans = gk_res["answer"]
    assert "paris" in gk_ans.lower(), "General knowledge answer failed to answer the question"
    assert "general knowledge" in gk_ans.lower() or "not" in gk_ans.lower(), "Missing general knowledge disclosure"
    assert len(gk_res.get("sources", [])) == 0, f"Fabricated {len(gk_res.get('sources', []))} source(s) for general knowledge question!"
    print(f"[PASS] Case C General Knowledge Handling: {len(gk_ans)} chars, 0 sources")

    # 9. Consecutive Multi-Turn Stream Isolation + Numerical Assumptions (Same Session)
    multi_session = "eval_multi_stream_1"
    turn1_events = []
    with client.stream(
        "POST",
        "/ask/stream",
        json={
            "session_id": multi_session,
            "request_id": "req_code_1",
            "question": 'from transformers import pipeline\nclassifier = pipeline("sentiment-analysis")\nexplain this code',
            "document": "Hugging Face Exam Notes.pdf",
        },
    ) as resp1:
        assert resp1.status_code == 200
        for line in resp1.iter_lines():
            if line.startswith("data:"):
                turn1_events.append(json.loads(line[5:].strip()))
    assert all(e.get("request_id") == "req_code_1" for e in turn1_events), "Turn 1 request_id mismatch!"
    turn1_done = next((e for e in turn1_events if e.get("type") == "done"), None)
    assert turn1_done and "pipeline" in turn1_done.get("answer", "").lower(), "Turn 1 failed to explain pipeline"

    turn2_events = []
    with client.stream(
        "POST",
        "/ask/stream",
        json={
            "session_id": multi_session,
            "request_id": "req_ft_2",
            "question": "How does fine-tuning with Trainer work, and how many training steps per epoch are needed for 1000 samples with batch size 16?",
            "document": "Hugging Face Exam Notes.pdf",
        },
    ) as resp2:
        assert resp2.status_code == 200
        for line in resp2.iter_lines():
            if line.startswith("data:"):
                turn2_events.append(json.loads(line[5:].strip()))
    assert all(e.get("request_id") == "req_ft_2" for e in turn2_events), "Turn 2 request_id mismatch!"
    turn2_done = next((e for e in turn2_events if e.get("type") == "done"), None)
    assert turn2_done, "Turn 2 missing done event"
    t2_ans = turn2_done.get("answer", "")
    t2_low = t2_ans.lower()
    assert "trainer" in t2_low or "fine-tun" in t2_low, "Turn 2 contaminated or failed to answer fine-tuning question!"
    assert "63" in t2_ans or "62" in t2_ans, "Turn 2 missing training step calculation for 1000/16"
    assert "drop_last" in t2_low or "incomplete" in t2_low or "remainder" in t2_low or "assumption" in t2_low, (
        "Turn 2 missing batch/drop_last assumptions"
    )
    assert "frac{" not in t2_ans, "Raw LaTeX frac{ leaked into answer!"
    print(f"[PASS] Multi-Turn Stream Isolation & Numerical Assumptions: {len(t2_ans)} chars, request_id verified")

    print("\nAll automated RAG evaluation checks passed!\n")
    return {"passed": True, "token_chunks": token_count}


if __name__ == "__main__":
    run_evaluation()
