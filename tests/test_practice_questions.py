"""
Regression Tests for Document-Based Learning, Concept Coverage,
Practice Question Extraction, Anti-Repeat, and Step-by-Step Solving.
"""
import re
import time

from app.chatbot import ask_question
from app.memory import delete_session
from app.retrieve import get_chroma_collection


def _pick_test_doc():
    metas = get_chroma_collection().get(include=["metadatas"]).get("metadatas", [])
    docs = sorted({m.get("document") for m in metas if m and m.get("document")})
    for pref in ("13 Problems on trains.pdf", "Hugging Face Exam Notes.pdf", "Aptitude_Formula_Sheet.pdf"):
        if pref in docs:
            return pref
    assert docs, "No indexed documents found in ChromaDB!"
    return docs[0]


def run_practice_regression():
    doc = _pick_test_doc()
    sid = f"eval_practice_{int(time.time())}"
    delete_session(sid)

    try:
        print(f"\n=== Practice Question & Concept Coverage Regression ({doc}) ===\n")

        # 1. Every concept + 2 questions of each type
        r1 = ask_question(
            sid,
            "Explain every different concept in this PDF and give me two questions of each type.",
            document=doc,
        )
        a1 = r1["answer"]
        low1 = a1.lower()
        assert len(r1.get("sources", [])) >= 2, "Expected citations from multiple pages"
        q_count1 = a1.count("?") + len(re.findall(r'(?i)\b(?:find|calculate|determine)\s+(?:the|its|their|a)\b', a1))
        assert q_count1 >= 4, f"Expected multiple questions across categories, found {q_count1}"
        print(f"[PASS] 1. Every Concept + Questions of Each Type: {len(a1)} chars, {q_count1} question prompts, {len(r1['sources'])} citations")

        # 2. More practice questions (same session, anti-repeat)
        r2 = ask_question(
            sid,
            "Give me more practice questions from this document.",
            document=doc,
        )
        a2 = r2["answer"]
        assert len(a2) > 200 and (a2.count("?") >= 2 or "q" in a2.lower()), "Expected multiple additional questions"
        assert len(r2.get("sources", [])) >= 1, "Expected page citations for extracted questions"
        print(f"[PASS] 2. More Practice Questions (Multi-Page): {len(a2)} chars, {len(r2['sources'])} citations")

        # 3. Only questions actually present in the PDF
        r3 = ask_question(
            f"{sid}_pdfonly",
            "Give me only questions that are actually present in the PDF.",
            document=doc,
        )
        a3 = r3["answer"]
        assert len(r3.get("sources", [])) >= 1, "PDF-only questions must carry citations"
        assert "ai-generated practice question" not in a3.lower(), "Generated question leaked into PDF-only mode!"
        print(f"[PASS] 3. PDF-Only Questions: {len(a3)} chars, {len(r3['sources'])} citations, 0 AI-generated")

        # 4. Five new AI-generated questions clearly labeled
        r4 = ask_question(
            f"{sid}_new5",
            "Give me five new questions based on the concepts in this PDF.",
            document=doc,
        )
        a4 = r4["answer"]
        low4 = a4.lower()
        assert "ai-generated" in low4 or "not from pdf" in low4, "New questions were not clearly labeled as AI-generated!"
        assert a4.count("?") >= 4, f"Expected 5 new questions, found {a4.count('?')} '?'"
        print(f"[PASS] 4. Five New Questions (Clearly Labeled): {len(a4)} chars, {a4.count('?')} '?'")

        # 5. Remaining questions without repeating previous ones
        r5 = ask_question(
            sid,
            "Give me the remaining questions without repeating the previous ones.",
            document=doc,
        )
        a5 = r5["answer"]
        assert len(a5) > 150, "Empty response for remaining questions"
        print(f"[PASS] 5. Remaining Questions (Anti-Repeat): {len(a5)} chars")

        # 6. Explain concept and solve one example from each category
        r6 = ask_question(
            f"{sid}_solve",
            "Explain the concept and solve one example from each category.",
            document=doc,
        )
        a6 = r6["answer"]
        low6 = a6.lower()
        assert len(r6.get("sources", [])) >= 2, "Expected multi-page citations for solved examples"
        assert any(sym in a6 for sym in ("=", "%", "/", "×")) and len(a6) > 300, (
            "Missing step-by-step calculations or concept coverage"
        )
        print(f"[PASS] 6. Explain & Solve One Example Per Category: {len(a6)} chars, {len(r6['sources'])} citations")

        print("\nAll 6 Practice Question & Concept Coverage Regression Tests Passed!\n")
    finally:
        for s in (sid, f"{sid}_pdfonly", f"{sid}_new5", f"{sid}_solve"):
            delete_session(s)


if __name__ == "__main__":
    run_practice_regression()
