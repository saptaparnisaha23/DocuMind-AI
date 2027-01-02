"""
Global, format-agnostic citation source-text matching and confidence scoring.

Explicitly separates three distinct concepts across PDF, DOCX, PPTX, TXT, and Markdown:
1. Retrieval relevance  — how relevant the retrieved chunk is to the user's question.
2. Source text matching — how closely the cited passage matches the actual document text.
3. Citation confidence  — how reliably the citation points to the supporting passage.

Zero changes to retrieval, embeddings, chunking, prompts, or LLM generation.
"""
from __future__ import annotations

import difflib
import re
import unicodedata
from typing import Dict, List

# Common extraction artifacts across PDF, DOCX, PPTX, TXT, Markdown
_LIGATURE_MAP = str.maketrans({
    "\ufb00": "ff",
    "\ufb01": "fi",
    "\ufb02": "fl",
    "\ufb03": "ffi",
    "\ufb04": "ffl",
    "\u2018": "'",
    "\u2019": "'",
    "\u201c": '"',
    "\u201d": '"',
    "\u2013": "-",
    "\u2014": "-",
    "\u2212": "-",
    "\u00a0": " ",
    "\u200b": "",
    "\ufeff": "",
})

_STOPWORDS = frozenset({
    "the", "and", "for", "with", "that", "this", "from", "are", "was", "were",
    "have", "has", "had", "not", "but", "you", "your", "can", "will", "into",
    "about", "also", "more", "than", "then", "when", "which", "what", "where",
    "there", "their", "they", "them", "been", "being", "does", "did", "some",
    "such", "each", "only", "both", "very", "just", "over", "after", "before",
})

# Confidence badge thresholds (single source of truth)
HIGH_MATCH_THRESHOLD = 75
MEDIUM_MATCH_THRESHOLD = 50


def normalize_citation_text(text: str, strip_punctuation: bool = False) -> str:
    """Normalize text across PDF/DOCX/PPTX/TXT/MD extraction quirks."""
    if not text:
        return ""
    s = unicodedata.normalize("NFKC", text)
    s = s.translate(_LIGATURE_MAP)
    # Remove HTML highlight tags that may be present in preview snippets
    s = re.sub(r"<[^>]+>", " ", s)
    # Strip lightweight Markdown emphasis/heading markers
    s = re.sub(r"(?m)^#{1,6}\s+", "", s)
    s = re.sub(r"[*_`~]+", "", s)
    # Fix line-break hyphenation common in PDF extraction (e.g., "transfor-\nmation")
    s = re.sub(r"(\w)-\s*\r?\n\s*(\w)", r"\1\2", s)
    # Collapse CRLF / CR / LF / tabs / repeated spaces
    s = s.replace("\r\n", " ").replace("\r", " ").replace("\n", " ")
    s = s.lower()
    if strip_punctuation:
        s = re.sub(r"[^\w\s]", " ", s)
    s = re.sub(r"\s+", " ", s).strip()
    return s


def _tokenize_content(text: str) -> List[str]:
    norm = normalize_citation_text(text, strip_punctuation=True)
    return [t for t in norm.split() if len(t) >= 2 and t not in _STOPWORDS]


def _best_window_fuzzy_ratio(needle: str, haystack: str) -> float:
    """Return best SequenceMatcher similarity (0.0–1.0) of needle against a haystack window."""
    if not needle or not haystack:
        return 0.0
    if len(haystack) <= len(needle) * 1.4:
        return difflib.SequenceMatcher(None, needle, haystack).ratio()

    n_words = needle.split()
    h_words = haystack.split()
    if not n_words or not h_words:
        return 0.0
    win = max(1, min(len(h_words), len(n_words) + 6))
    step = max(1, min(4, len(n_words) // 4))

    best = 0.0
    for start in range(0, max(1, len(h_words) - win + 1), step):
        candidate = " ".join(h_words[start : start + win])
        ratio = difflib.SequenceMatcher(None, needle, candidate).ratio()
        if ratio > best:
            best = ratio
            if best >= 0.96:
                break
    return best


def compute_source_text_match(
    cited_text: str,
    source_text: str,
    *,
    doc_match: bool = True,
) -> Dict[str, object]:
    """
    Measure how closely `cited_text` corresponds to `source_text` from the original document.

    Returns dict with:
      - source_match_pct: int (0..100)
      - match_type: "exact" | "normalized_exact" | "fuzzy_high" | "partial" | "unverified"
      - verified: bool
    """
    if not doc_match or not cited_text or not source_text:
        return {"source_match_pct": 0, "match_type": "unverified", "verified": False}

    # 1. Exact case-insensitive whitespace-collapsed match (handles line wraps, CRLF, Unicode)
    norm_cited = normalize_citation_text(cited_text, strip_punctuation=False)
    norm_source = normalize_citation_text(source_text, strip_punctuation=False)

    if len(norm_cited) < 4 or len(norm_source) < 4:
        return {"source_match_pct": 0, "match_type": "unverified", "verified": False}

    if norm_cited in norm_source:
        return {"source_match_pct": 100, "match_type": "exact", "verified": True}

    # 2. Punctuation-insensitive normalized match (minor punctuation / DOCX/PPTX formatting diffs)
    alnum_cited = normalize_citation_text(cited_text, strip_punctuation=True)
    alnum_source = normalize_citation_text(source_text, strip_punctuation=True)

    if alnum_cited and alnum_cited in alnum_source:
        return {"source_match_pct": 98, "match_type": "normalized_exact", "verified": True}

    # 3. Token-level coverage + best sliding-window fuzzy similarity
    cited_tokens = _tokenize_content(cited_text)
    source_tokens_set = set(_tokenize_content(source_text))

    if not cited_tokens or not source_tokens_set:
        return {"source_match_pct": 0, "match_type": "unverified", "verified": False}

    unique_cited = set(cited_tokens)
    token_coverage = len(unique_cited & source_tokens_set) / len(unique_cited)
    fuzzy_ratio = _best_window_fuzzy_ratio(alnum_cited, alnum_source)

    # Combine lexical coverage (primary for partial excerpts) and sequence similarity
    blended = max(
        0.55 * token_coverage + 0.45 * fuzzy_ratio,
        token_coverage * 0.92 if token_coverage >= 0.85 else 0.0,
    )
    pct = min(97, max(0, round(blended * 100)))

    if pct >= 85:
        return {"source_match_pct": pct, "match_type": "fuzzy_high", "verified": True}
    if pct >= MEDIUM_MATCH_THRESHOLD:
        return {"source_match_pct": pct, "match_type": "partial", "verified": True}
    return {"source_match_pct": pct, "match_type": "unverified", "verified": False}


def compute_citation_confidence(
    retrieval_relevance_pct: int | float,
    source_match_pct: int | float,
    verified: bool,
) -> int:
    """
    Combine source-text verification (primary) with retrieval relevance (secondary).

    - An exact or verified source passage is NEVER downgraded to Low Match solely
      because the raw retrieval score (cosine distance / RRF) was low.
    - An unverified / incorrect citation passage is capped strictly below MEDIUM_MATCH_THRESHOLD
      so it never displays a falsely high confidence badge.
    """
    ret = max(0.0, min(100.0, float(retrieval_relevance_pct)))
    src = max(0.0, min(100.0, float(source_match_pct)))

    if not verified or src < MEDIUM_MATCH_THRESHOLD:
        return min(MEDIUM_MATCH_THRESHOLD - 1, max(0, round(src)))

    if src >= 98.0:
        return min(100, max(95, round(src)))

    if src >= HIGH_MATCH_THRESHOLD:
        # Weight actual source correspondence strongly (85%) over retrieval score (15%)
        return min(99, max(HIGH_MATCH_THRESHOLD, round(0.85 * src + 0.15 * ret)))

    # Partial verified match (50–74%)
    return min(90, max(MEDIUM_MATCH_THRESHOLD, round(0.80 * src + 0.20 * ret)))


def classify_citation_confidence(confidence_pct: int | float) -> str:
    """Single source of truth for High / Medium / Low confidence classification."""
    pct = float(confidence_pct)
    if pct >= HIGH_MATCH_THRESHOLD:
        return "High"
    if pct >= MEDIUM_MATCH_THRESHOLD:
        return "Medium"
    return "Low"
