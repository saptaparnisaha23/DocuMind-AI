"""
Automated tests for global citation source-text matching & confidence scoring.
Covers PDF, DOCX, PPTX, TXT, Markdown formats and all 10 edge cases.
Run with: python -m tests.test_citation_matcher
"""
from app.citation_matcher import (
    classify_citation_confidence,
    compute_citation_confidence,
    compute_source_text_match,
)


def test_exact_match_returns_100():
    src = "Reciprocal Rank Fusion combines dense vector and BM25 rankings using k = 60."
    res = compute_source_text_match(src, src)
    assert res["source_match_pct"] == 100
    assert res["match_type"] == "exact"
    assert res["verified"] is True


def test_low_retrieval_score_does_not_downgrade_exact_citation():
    src = "Transformer decoders apply masked self-attention during parallel training."
    res = compute_source_text_match(src, src)
    conf = compute_citation_confidence(retrieval_relevance_pct=28, source_match_pct=res["source_match_pct"], verified=res["verified"])
    assert res["source_match_pct"] == 100
    assert conf >= 95
    assert classify_citation_confidence(conf) == "High"


def test_whitespace_linebreaks_and_unicode_normalization():
    source_pdf = "The transfor-\nmation uses\u00a0“scaled dot\u2013product”   attention\r\nacross multiple heads."
    cited = "The transformation uses \"scaled dot-product\" attention across multiple heads."
    res = compute_source_text_match(cited, source_pdf)
    assert res["source_match_pct"] >= 98
    assert res["verified"] is True


def test_minor_punctuation_differences_docx_pptx():
    docx_source = "Gradient descent updates weights iteratively; learning rate controls step size!"
    cited = "Gradient descent updates weights iteratively, learning rate controls step size."
    res = compute_source_text_match(cited, docx_source)
    assert res["source_match_pct"] == 98
    assert res["match_type"] == "normalized_exact"


def test_markdown_formatting_stripped_cleanly():
    md_source = "## Architecture\nDocuMind uses **ChromaDB** and `BM25` for *hybrid retrieval*."
    cited = "DocuMind uses ChromaDB and BM25 for hybrid retrieval."
    res = compute_source_text_match(cited, md_source)
    assert res["source_match_pct"] == 100


def test_txt_crlf_and_indentation():
    txt_source = "  Rate limit:   60 requests per minute.\r\n  Auth: workspace scoped.\r\n"
    cited = "Rate limit: 60 requests per minute."
    res = compute_source_text_match(cited, txt_source)
    assert res["source_match_pct"] == 100


def test_partial_passage_scores_proportionally_lower():
    source = "Cross-encoders score query-document pairs jointly for higher precision. Bi-encoders encode them separately for fast dense vector search."
    cited = "Cross-encoders score query-document pairs jointly and use heavy GPU clusters for training."
    res = compute_source_text_match(cited, source)
    assert 50 <= res["source_match_pct"] < 85
    assert res["verified"] is True


def test_incorrect_citation_gets_low_confidence():
    source = "ChromaDB stores dense vector embeddings for semantic retrieval."
    wrong = "The mitochondria is the powerhouse of the eukaryotic cell."
    res = compute_source_text_match(wrong, source)
    conf = compute_citation_confidence(retrieval_relevance_pct=92, source_match_pct=res["source_match_pct"], verified=res["verified"])
    assert res["source_match_pct"] < 50
    assert res["verified"] is False
    assert conf < 50
    assert classify_citation_confidence(conf) == "Low"


def test_wrong_document_match_rejected():
    source = "Identical sentence across two uploaded documents."
    res = compute_source_text_match(source, source, doc_match=False)
    assert res["source_match_pct"] == 0
    assert res["verified"] is False
    assert classify_citation_confidence(compute_citation_confidence(90, 0, False)) == "Low"


def test_multiline_pptx_slide_excerpt():
    pptx_source = "Q14. A pipe fills a cistern in 8 hours.\nAfter half the tank is filled,\nthree more similar taps are opened."
    cited = "A pipe fills a cistern in 8 hours. After half the tank is filled, three more similar taps are opened."
    res = compute_source_text_match(cited, pptx_source)
    assert res["source_match_pct"] == 100


def run_all():
    tests = [
        test_exact_match_returns_100,
        test_low_retrieval_score_does_not_downgrade_exact_citation,
        test_whitespace_linebreaks_and_unicode_normalization,
        test_minor_punctuation_differences_docx_pptx,
        test_markdown_formatting_stripped_cleanly,
        test_txt_crlf_and_indentation,
        test_partial_passage_scores_proportionally_lower,
        test_incorrect_citation_gets_low_confidence,
        test_wrong_document_match_rejected,
        test_multiline_pptx_slide_excerpt,
    ]
    for t in tests:
        t()
        print(f"PASS  {t.__name__}")
    print(f"\nAll {len(tests)}/{len(tests)} citation matcher tests PASSED.")


if __name__ == "__main__":
    run_all()
