"""
Multi-Subject Teaching & Explanation Quality Evaluation Suite.
Tests whether DocuMind-AI teaches like an effective tutor (intuition/why before
formulas, worked examples, adaptive depth across request types, and learning
features like Explain Simply & Flashcards) across diverse subjects.
"""
import time
from app.embed import store_chunks_batch
from app.retrieve import get_chroma_collection
from app.chatbot import ask_question
from app.memory import delete_session

TEACHING_DOCS = {
    "__teach_physics_relspeed.pdf": {
        "doc_id": "teach_phys",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Relative Speed",
                "text": (
                    "Relative Speed: When two objects move in opposite directions at speeds u and v, "
                    "their relative speed is u + v. When they move in the same direction, their relative speed is |u - v|. "
                    "Time to cross = Total Distance / Relative Speed."
                ),
            }
        ],
    },
    "__teach_cs_hash.pdf": {
        "doc_id": "teach_cs",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Hash Tables & Collisions",
                "text": (
                    "A hash table maps keys to array indices using a hash function h(key) % capacity, achieving O(1) average lookup. "
                    "When two keys map to the same index (collision), chaining stores a linked list at each bucket, whereas "
                    "open addressing probes for the next empty slot."
                ),
            }
        ],
    },
    "__teach_fin_wacc.pdf": {
        "doc_id": "teach_fin",
        "ext": ".pdf",
        "chunks": [
            {
                "page": 1,
                "chunk": 1,
                "section_heading": "Weighted Average Cost of Capital",
                "text": (
                    "WACC = (E/V)*Re + (D/V)*Rd*(1 - Tc), where E is market value of equity, D is debt, V = E + D, "
                    "Re is cost of equity, Rd is cost of debt, and Tc is corporate tax rate."
                ),
            }
        ],
    },
}


def setup_teaching():
    cleanup_teaching()
    for name, info in TEACHING_DOCS.items():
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
        store_chunks_batch(items, source_name=name, document_id=info["doc_id"], extension=info["ext"])


def cleanup_teaching():
    coll = get_chroma_collection()
    for name in TEACHING_DOCS:
        try:
            coll.delete(where={"document": name})
        except Exception:
            pass


def run_teaching_suite():
    setup_teaching()
    sids = []
    try:
        print("\n=== Multi-Subject Teaching & Explanation Quality Evaluation ===\n")
        passed = 0

        # 1. Teach me from scratch (Why + intuition + worked example)
        sid1 = f"eval_teach_1_{int(time.time())}"
        sids.append(sid1)
        r1 = ask_question(
            sid1,
            "Teach me relative speed from scratch. Explain why we add speeds in opposite directions and show a worked example.",
            document="__teach_physics_relspeed.pdf",
        )
        a1 = r1["answer"]
        low1 = a1.lower()
        ok1 = (
            len(a1) > 400
            and any(w in low1 for w in ("because", "since", "each second", "each hour", "closer", "combined", "why"))
            and "u + v" in low1
            and len(r1.get("sources", [])) >= 1
        )
        if ok1:
            passed += 1
        print(f"[{'PASS' if ok1 else 'FAIL'}] 1. Teach From Scratch (Why-First + Example): {len(a1)} chars, {len(r1.get('sources', []))} citations")

        # 2. Concise "What is X?" vs detailed "Teach me"
        sid2 = f"eval_teach_2_{int(time.time())}"
        sids.append(sid2)
        r2 = ask_question(sid2, "What is WACC?", document="__teach_fin_wacc.pdf")
        a2 = r2["answer"]
        ok2 = 80 < len(a2) < len(a1) and "wacc" in a2.lower() and len(r2.get("sources", [])) >= 1
        if ok2:
            passed += 1
        print(f"[{'PASS' if ok2 else 'FAIL'}] 2. Adaptive Depth ('What is WACC?' shorter than 'Teach me'): {len(a2)} chars")

        # 3. Learning Feature: Explain Simply (CS Hash Tables)
        sid3 = f"eval_teach_3_{int(time.time())}"
        sids.append(sid3)
        r3 = ask_question(sid3, "Explain the main concepts in simple terms", document="__teach_cs_hash.pdf")
        a3 = r3["answer"]
        low3 = a3.lower()
        ok3 = "collision" in low3 and ("chaining" in low3 or "open addressing" in low3) and len(r3.get("sources", [])) >= 1
        if ok3:
            passed += 1
        print(f"[{'PASS' if ok3 else 'FAIL'}] 3. Explain Simply (CS Hash Tables): {len(a3)} chars, {len(r3.get('sources', []))} citations")

        # 4. Learning Feature: Flashcards
        sid4 = f"eval_teach_4_{int(time.time())}"
        sids.append(sid4)
        r4 = ask_question(sid4, "Create flashcards with core definitions", document="__teach_cs_hash.pdf")
        a4 = r4["answer"]
        ok4 = len(a4) > 150 and "hash" in a4.lower() and len(r4.get("sources", [])) >= 1
        if ok4:
            passed += 1
        print(f"[{'PASS' if ok4 else 'FAIL'}] 4. Flashcards Feature: {len(a4)} chars, {len(r4.get('sources', []))} citations")

        print(f"\nSummary: {passed}/4 teaching quality tests passed.\n")
        assert passed == 4, f"{4 - passed} teaching test(s) failed!"
    finally:
        cleanup_teaching()
        for sid in sids:
            delete_session(sid)


if __name__ == "__main__":
    run_teaching_suite()
