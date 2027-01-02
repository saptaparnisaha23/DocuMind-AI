"""
Automated tests for global citation relevance and source attribution filtering.
Covers all 6 required scenarios:
1. Direct answer clearly present in document
2. Multi-page answer with unrelated extra chunk excluded
3. Absent information / abstention (0 citations)
4. Basic arithmetic question ('1+2=?', 'what is 45 * 12?') (0 citations)
5. General knowledge question with no document grounding (0 citations)
6. Partial answer (citation preserved for supported part, stripped from abstention)
Run with: python -m tests.test_citation_relevance
"""
from app.citation_matcher import filter_relevant_citations, is_pure_arithmetic_query


def _cand(doc_text: str, page: int = 1, doc: str = "notes.pdf") -> dict:
    return {"doc": doc_text, "meta": {"document": doc, "page": page}, "score": 0.75}


def test_1_direct_grounded_answer_keeps_citation():
    candidates = [
        _cand("Project Helios encrypts all backups using AES-256-GCM with quarterly key rotation.", page=2),
        _cand("The cafeteria serves lunch from 12:00 PM to 2:00 PM on weekdays.", page=9),
    ]
    ans = "Project Helios encrypts backups using AES-256-GCM with quarterly key rotation [Citation 1]."
    cleaned, kept = filter_relevant_citations(ans, "What encryption does Project Helios use?", candidates)
    assert kept == [1], f"Expected [1], got {kept}"
    assert "[Citation 1]" in cleaned


def test_2_multipage_answer_excludes_unrelated_page():
    candidates = [
        _cand("Ridge regression applies an L2 penalty proportional to the square of coefficients.", page=3),
        _cand("Annual office holiday calendar includes New Year and Independence Day.", page=7),
        _cand("Lasso regression applies an L1 penalty which can shrink coefficients to exactly zero for feature selection.", page=5),
    ]
    ans = (
        "Ridge regression uses an L2 penalty on squared coefficients [Citation 1]. "
        "Lasso regression applies an L1 penalty that shrinks coefficients to zero for feature selection [Citation 3]."
    )
    cleaned, kept = filter_relevant_citations(ans, "Compare Ridge and Lasso regression penalties.", candidates)
    assert kept == [1, 3], f"Expected [1, 3], got {kept}"
    assert "[Citation 2]" not in cleaned


def test_3_absent_information_strips_all_citations():
    candidates = [
        _cand("Transformer encoders use multi-head self-attention and feed-forward layers.", page=1),
        _cand("Layer normalization stabilizes training dynamics.", page=2),
    ]
    ans = "I couldn't find sufficient information about the Mars Rover landing date in the uploaded document(s) [Citation 1]."
    cleaned, kept = filter_relevant_citations(ans, "When did the Mars Rover land?", candidates)
    assert kept == [], f"Expected [], got {kept}"
    assert "[Citation" not in cleaned


def test_4_basic_arithmetic_attaches_no_citations():
    candidates = [
        _cand("Linear regression minimizes mean squared error across training samples.", page=1),
    ]
    for q, ans in [("1+2=?", "3"), ("what is 45 * 12?", "540"), ("calculate (10 + 5) / 3", "5")]:
        assert is_pure_arithmetic_query(q) is True
        cleaned, kept = filter_relevant_citations(ans, q, candidates)
        assert kept == [], f"Expected [] for '{q}', got {kept}"
        assert "[Citation" not in cleaned

    # Ensure document-referencing math questions are NOT treated as standalone arithmetic
    assert is_pure_arithmetic_query("Solve question 3 from the PDF: 12 * 5") is False
    assert is_pure_arithmetic_query("Using the formula on page 2, calculate 4 + 6") is False


def test_5_general_knowledge_gets_no_citations():
    candidates = [
        _cand("ChromaDB stores dense embeddings for fast semantic document retrieval.", page=1),
        _cand("Okapi BM25 scores lexical keyword matches across tokenized chunks.", page=2),
    ]
    ans = "The capital of France is Paris, known for the Eiffel Tower and the Louvre Museum."
    cleaned, kept = filter_relevant_citations(ans, "What is the capital of France?", candidates)
    assert kept == [], f"Expected [], got {kept}"
    assert "[Citation" not in cleaned


def test_6_partial_answer_preserves_supported_and_strips_absent():
    candidates = [
        _cand("DocuMind uses Reciprocal Rank Fusion with k = 60 to merge dense and BM25 rankings.", page=4),
        _cand("Unrelated appendix listing typography guidelines and margin widths.", page=12),
    ]
    ans = (
        "DocuMind uses Reciprocal Rank Fusion with k = 60 to merge dense and BM25 rankings [Citation 1]. "
        "The document does not contain benchmark latency numbers for GPU clusters [Citation 2]."
    )
    cleaned, kept = filter_relevant_citations(ans, "What RRF k value and GPU latency does DocuMind report?", candidates)
    assert kept == [1], f"Expected [1], got {kept}"
    assert "[Citation 1]" in cleaned
    assert "[Citation 2]" not in cleaned


def test_unrelated_explicit_citation_dropped():
    candidates = [
        _cand("Kafka partitions topics across brokers for horizontal throughput.", page=1),
        _cand("The recipe calls for flour, sugar, butter, and vanilla extract.", page=8),
    ]
    ans = "Kafka partitions topics across brokers for horizontal throughput [Citation 1] [Citation 2]."
    cleaned, kept = filter_relevant_citations(ans, "How does Kafka scale?", candidates)
    assert kept == [1], f"Expected [1], got {kept}"
    assert "[Citation 2]" not in cleaned


def run_all():
    tests = [
        test_1_direct_grounded_answer_keeps_citation,
        test_2_multipage_answer_excludes_unrelated_page,
        test_3_absent_information_strips_all_citations,
        test_4_basic_arithmetic_attaches_no_citations,
        test_5_general_knowledge_gets_no_citations,
        test_6_partial_answer_preserves_supported_and_strips_absent,
        test_unrelated_explicit_citation_dropped,
    ]
    for t in tests:
        t()
        print(f"PASS  {t.__name__}")
    print(f"\nAll {len(tests)}/{len(tests)} citation relevance tests PASSED.")


if __name__ == "__main__":
    run_all()
