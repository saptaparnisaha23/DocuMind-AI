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


# ---------------------------------------------------------------------------
# Citation Relevance & Attribution Filtering (Global, Domain-Agnostic)
# ---------------------------------------------------------------------------
_DOC_REFERENCE_RE = re.compile(
    r"\b(?:pdf|docx?|pptx?|file|document|doc|uploaded|source|page|slide|section|chapter|table|figure|"
    r"problem|question|exercise|q\.?\s*\d+|given|according to|from the|in the|notes|paper|textbook)\b",
    re.IGNORECASE,
)

_PURE_ARITHMETIC_PREFIX_RE = re.compile(
    r"^(?:what\s+is|whats|calculate|compute|evaluate|solve|find|tell\s+me|what'?s\s+the\s+(?:sum|value|result|answer)\s+of)?\s*",
    re.IGNORECASE,
)

_PURE_ARITHMETIC_EXPR_RE = re.compile(
    r"^[\d\s+\-*/×÷^().%=?,]+$",
)

_ABSENCE_PHRASES = (
    "couldn't find sufficient information",
    "could not find sufficient information",
    "couldn't find relevant information",
    "could not find relevant information",
    "couldn't find any information",
    "could not find any information",
    "does not contain",
    "do not contain",
    "doesn't contain",
    "don't contain",
    "no information",
    "no mention of",
    "not mentioned",
    "not provided",
    "not specified",
    "not available in",
    "not found in",
    "not covered in",
    "not present in",
    "does not appear in",
    "do not appear in",
    "absent from",
    "do not mention",
    "does not mention",
    "doesn't mention",
    "don't mention",
    "not discussed",
    "no details",
    "no reference",
    "does not address",
    "do not address",
    "beyond the scope",
    "outside the scope",
    "unrelated to",
    "do not have information",
    "don't have information",
    "cannot find",
    "unable to find",
    "insufficient information",
)


def is_pure_arithmetic_query(query: str) -> bool:
    """
    Return True only for standalone arithmetic expressions (e.g. '1+2=?', 'what is 25 * 4?')
    that do not reference an uploaded document, page, slide, or question number.
    """
    if not query or not query.strip():
        return False
    q = query.strip()
    if _DOC_REFERENCE_RE.search(q):
        return False
    body = _PURE_ARITHMETIC_PREFIX_RE.sub("", q).strip()
    # Must contain at least one digit AND at least one arithmetic operator
    if not re.search(r"\d", body):
        return False
    if not re.search(r"[+\-*/×÷^]", body):
        return False
    return bool(_PURE_ARITHMETIC_EXPR_RE.match(body))


def _sentence_is_absence(sentence: str) -> bool:
    low = (sentence or "").lower()
    return any(p in low for p in _ABSENCE_PHRASES)


def strip_citations_from_absence_sentences(answer_text: str) -> str:
    """Remove [Citation X] tags attached directly to sentences disclosing missing information."""
    if not answer_text:
        return answer_text
    parts = re.split(r"((?<=[.!?])\s+|\n+)", answer_text)
    out = []
    for part in parts:
        if _sentence_is_absence(part) and "[Citation " in part:
            cleaned = re.sub(r"\s*\[Citation \d+\]", "", part)
            cleaned = re.sub(r"[ \t]+([.,;:!?])", r"\1", cleaned)
            out.append(cleaned)
        else:
            out.append(part)
    return "".join(out)


def is_full_abstention_answer(answer_text: str) -> bool:
    """
    Return True when the entire response is an abstention (missing evidence in documents),
    and False when the response contains substantive grounded claims alongside a partial note.
    """
    if not answer_text or not answer_text.strip():
        return False
    low = answer_text.lower()
    has_absence = any(p in low for p in _ABSENCE_PHRASES)
    if not has_absence:
        return False

    # Inspect substantive non-empty sentences (ignoring short lead-ins / headings)
    sentences = [
        s.strip()
        for s in re.split(r"(?<=[.!?])\s+|\n+", answer_text)
        if len(s.strip()) >= 18
    ]
    if not sentences:
        return True

    non_absence_with_citations = [
        s for s in sentences if not _sentence_is_absence(s) and "[Citation " in s
    ]
    if non_absence_with_citations:
        # Partial answer: some claims are genuinely grounded with citations
        return False

    absence_count = sum(1 for s in sentences if _sentence_is_absence(s))
    # Full abstention if majority of substantive sentences disclose missing evidence,
    # or if it uses the canonical abstention opening without grounded citations.
    if absence_count >= max(1, len(sentences) / 2):
        return True
    first_low = sentences[0].lower()
    return any(
        k in first_low
        for k in (
            "couldn't find sufficient information",
            "could not find sufficient information",
            "couldn't find relevant information",
            "could not find relevant information",
            "does not contain",
            "do not contain",
            "not found in",
        )
    )


def strip_all_citation_tags(answer_text: str) -> str:
    """Strip all [Citation X] / [X] markers cleanly without leaving broken spacing."""
    if not answer_text:
        return answer_text
    cleaned = re.sub(
        r"\s*\[(?:Citations?\s+)?\d+(?:\s*,\s*(?:Citations?\s*)?\d+)*\]",
        "",
        answer_text,
        flags=re.IGNORECASE,
    )
    cleaned = re.sub(r"[ \t]+([.,;:!?])", r"\1", cleaned)
    return cleaned.strip()


def filter_relevant_citations(
    clean_answer: str,
    question: str,
    selected_candidates: List[dict],
) -> tuple[str, List[int]]:
    """
    Determine which retrieved candidate indices (1-based) genuinely support `clean_answer`.

    Returns (updated_answer, relevant_old_indices):
      - Returns ([]) and strips tags for pure arithmetic queries (e.g., '1+2=?').
      - Returns ([]) and strips tags for full abstention answers.
      - Removes stray citation tags from abstention sentences in partial answers while
        preserving citations on genuinely supported claims.
      - Drops explicitly cited chunks that share no meaningful content overlap with the
        citing sentences or question.
      - Never blindly attaches all retrieved chunks when no citations were emitted.
    """
    if not selected_candidates:
        return strip_all_citation_tags(clean_answer), []

    # 1. Pure arithmetic queries should never be attributed to uploaded documents
    if is_pure_arithmetic_query(question):
        return strip_all_citation_tags(clean_answer), []

    # 2. Full abstention responses should not display unrelated document citations
    if is_full_abstention_answer(clean_answer):
        return strip_all_citation_tags(clean_answer), []

    # 2b. Out-of-document question guard: if the answer discloses missing info AND
    #     none of the question's distinctive terms appear in any retrieved chunk
    #     (e.g., "Who is Virat Kohli?" -> "The docs only cover Transformers [1]. No mention of Virat Kohli."),
    #     do NOT attach unrelated document citations.
    q_tokens_check = set(_tokenize_content(question))
    all_chunk_tokens = set().union(*[set(_tokenize_content(c.get("doc", ""))) for c in selected_candidates])
    if (
        q_tokens_check
        and len(q_tokens_check & all_chunk_tokens) == 0
        and any(p in clean_answer.lower() for p in _ABSENCE_PHRASES)
    ):
        return strip_all_citation_tags(clean_answer), []

    # 3. For partial answers, strip stray citations sitting on absence-disclosure sentences
    updated_answer = strip_citations_from_absence_sentences(clean_answer)

    cited_indices = sorted({int(x) for x in re.findall(r"\[Citation (\d+)\]", updated_answer)})

    # Build per-chunk content token sets
    chunk_tokens = [set(_tokenize_content(c.get("doc", ""))) for c in selected_candidates]
    ans_tokens = set(_tokenize_content(strip_all_citation_tags(updated_answer)))
    q_tokens = set(_tokenize_content(question))

    # 4. Validate explicitly cited chunks so irrelevant pages aren't kept
    if cited_indices:
        cited_sents: Dict[int, List[str]] = {}
        for sent in re.split(r"(?<=[.!?])\s+|\n+", updated_answer):
            if _sentence_is_absence(sent):
                continue
            for m in re.findall(r"\[Citation (\d+)\]", sent):
                cited_sents.setdefault(int(m), []).append(re.sub(r"\[Citation \d+\]", "", sent))

        kept: List[int] = []
        dropped: List[int] = []
        for idx in cited_indices:
            if not (1 <= idx <= len(chunk_tokens)):
                dropped.append(idx)
                continue
            c_toks = chunk_tokens[idx - 1]
            s_toks = set(_tokenize_content(" ".join(cited_sents.get(idx, []))))
            s_overlap = len(s_toks & c_toks)
            q_overlap = len(q_tokens & c_toks)
            # Keep if the citing sentence shares meaningful content with the chunk,
            # or (for very short answers like a number/name) the question matches strongly.
            if s_overlap >= 2 or (len(s_toks) <= 4 and (s_overlap >= 1 or q_overlap >= 2)):
                kept.append(idx)
            else:
                dropped.append(idx)

        for idx in dropped:
            updated_answer = re.sub(rf"\s*\[Citation {idx}\]", "", updated_answer)
        updated_answer = re.sub(r"[ \t]+([.,;:!?])", r"\1", updated_answer).strip()
        return updated_answer, kept

    # 5. No explicit citations emitted by LLM: attach ONLY strongly grounded chunks
    #    (never blindly attach all retrieved chunks for general-knowledge/math answers).
    if not ans_tokens:
        return updated_answer, []

    inferred: List[int] = []
    for idx, c_toks in enumerate(chunk_tokens, start=1):
        ans_ov = len(ans_tokens & c_toks)
        ans_cov = ans_ov / len(ans_tokens)
        q_ov = len(q_tokens & c_toks)
        if (ans_ov >= 3 and ans_cov >= 0.25) or (ans_ov >= 2 and q_ov >= 2 and ans_cov >= 0.20):
            inferred.append(idx)

    return updated_answer, inferred
