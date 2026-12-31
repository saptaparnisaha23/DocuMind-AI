import math
import re
import sys
from collections import Counter
from functools import lru_cache
from pathlib import Path

import chromadb

from app.embed import embed_query_cached
from app.rag_config import DEFAULT_RAG_CONFIG, RAGConfig

if hasattr(sys.stdout, "reconfigure"):
    try:
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
        sys.stderr.reconfigure(encoding="utf-8", errors="replace")
    except Exception:
        pass

PROJECT_ROOT = Path(__file__).resolve().parent.parent


def safe_print(*args, **kwargs):
    try:
        print(*args, **kwargs)
    except Exception:
        try:
            cleaned = [str(a).encode("ascii", "replace").decode("ascii") for a in args]
            print(*cleaned, **kwargs)
        except Exception:
            pass


from app.embed import get_model


from app.storage import CHROMA_DIR


@lru_cache(maxsize=None)
def get_chroma_client():
    return chromadb.PersistentClient(path=str(CHROMA_DIR))


def get_chroma_collection():
    client = get_chroma_client()
    return client.get_or_create_collection("documind_ai")


class CollectionProxy:
    def __getattr__(self, name):
        return getattr(get_chroma_collection(), name)


collection = CollectionProxy()

_STOPWORDS = frozenset({
    "the", "is", "are", "was", "were", "a", "an", "and", "or", "of", "in", "on",
    "to", "for", "with", "by", "from", "at", "as", "that", "this", "it", "be",
    "have", "has", "had", "what", "which", "who", "whom", "whose", "where",
    "when", "why", "how", "can", "could", "would", "should", "do", "does", "did",
})


def _tokenize(text: str) -> list[str]:
    return [t for t in re.findall(r"[a-z0-9]+", text.lower()) if len(t) > 1 and t not in _STOPWORDS]


def _bm25_scores(query: str, corpus_docs: list[str], k1: float = 1.5, b: float = 0.75) -> list[float]:
    """Compute BM25 relevance scores across a filtered set of chunks."""
    if not corpus_docs:
        return []
    q_tokens = _tokenize(query)
    if not q_tokens:
        return [0.0] * len(corpus_docs)

    tokenized_docs = [_tokenize(d) for d in corpus_docs]
    n_docs = len(tokenized_docs)
    avg_dl = sum(len(d) for d in tokenized_docs) / max(1, n_docs)

    df = Counter()
    for doc_tokens in tokenized_docs:
        for term in set(doc_tokens):
            df[term] += 1

    scores: list[float] = []
    for doc_tokens in tokenized_docs:
        dl = len(doc_tokens)
        if dl == 0:
            scores.append(0.0)
            continue
        tf = Counter(doc_tokens)
        score = 0.0
        for term in q_tokens:
            if term not in tf:
                continue
            n_q = df.get(term, 0)
            idf = math.log((n_docs - n_q + 0.5) / (n_q + 0.5) + 1.0)
            freq = tf[term]
            denom = freq + k1 * (1.0 - b + b * (dl / max(1.0, avg_dl)))
            score += idf * ((freq * (k1 + 1.0)) / max(1e-9, denom))
        scores.append(score)
    return scores


def _expand_query_with_corpus_acronyms(question: str, corpus_docs: list[str]) -> str:
    """
    Dynamically expand uppercase acronyms in the query (e.g. 'DOL', 'EBIT', 'RRF')
    using 'Full Form (ACRONYM)' or 'ACRONYM (Full Form)' definitions present in the corpus.
    """
    acronyms = re.findall(r"\b[A-Z]{2,8}\b", question)
    if not acronyms or not corpus_docs:
        return question

    joined = "\n".join(corpus_docs[:40])
    expansions: list[str] = []
    for acr in dict.fromkeys(acronyms):
        m1 = re.search(rf"([A-Z][A-Za-z0-9\s\-]{{4,60}})\s*\(\s*{re.escape(acr)}\s*\)", joined)
        m2 = re.search(rf"\b{re.escape(acr)}\s*\(\s*([A-Za-z][A-Za-z0-9\s\-]{{4,60}})\s*\)", joined)
        if m1:
            expansions.append(m1.group(1).strip())
        elif m2:
            expansions.append(m2.group(1).strip())

    if expansions:
        return f"{question} {' '.join(expansions)}"
    return question


def retrieve_chunks(question, top_k=5, document=None, documents=None):
    """
    Hybrid retrieval combining dense ChromaDB vector similarity and BM25 sparse
    keyword scoring via Reciprocal Rank Fusion (RRF, k=60).
    """
    question = question.strip()

    if not question:
        return {"documents": [[]], "metadatas": [[]], "distances": [[]]}

    if documents is not None and isinstance(documents, list) and len(documents) == 0:
        safe_print(f"[RAG Retrieval Log] Query: '{question}' | Filter Documents: EMPTY [] -> 0 results")
        return {"documents": [[]], "metadatas": [[]], "distances": [[]]}

    model = get_model()
    coll = get_chroma_collection()

    where_clause = None
    if document:
        where_clause = {"document": document}
    elif documents and isinstance(documents, list):
        if len(documents) == 1:
            where_clause = {"document": documents[0]}
        elif len(documents) > 1:
            where_clause = {"document": {"$in": documents}}

    # Fetch filtered corpus for BM25 + dynamic acronym expansion
    try:
        corpus_res = (
            coll.get(where=where_clause, include=["documents", "metadatas"])
            if where_clause
            else coll.get(include=["documents", "metadatas"])
        )
        corpus_ids = corpus_res.get("ids", [])
        corpus_docs = corpus_res.get("documents", [])
        corpus_metas = corpus_res.get("metadatas", [])
    except Exception:
        corpus_ids, corpus_docs, corpus_metas = [], [], []

    search_text = _expand_query_with_corpus_acronyms(question, corpus_docs)
    embedding = list(embed_query_cached(search_text))

    n_dense = min(
        max(top_k * DEFAULT_RAG_CONFIG.dense_candidate_multiplier, DEFAULT_RAG_CONFIG.min_dense_candidates),
        max(len(corpus_docs), top_k),
    )
    if n_dense <= 0:
        return {"documents": [[]], "metadatas": [[]], "distances": [[]]}

    query_kwargs = {
        "query_embeddings": [embedding],
        "n_results": n_dense,
        "include": ["documents", "metadatas", "distances"],
    }
    if where_clause:
        query_kwargs["where"] = where_clause

    dense_results = coll.query(**query_kwargs)
    dense_ids = dense_results.get("ids", [[]])[0]
    dense_docs = dense_results.get("documents", [[]])[0]
    dense_metas = dense_results.get("metadatas", [[]])[0]
    dense_dists = dense_results.get("distances", [[]])[0]

    # Build unified candidate map keyed by chunk id (or fallback content key)
    rrf_k = DEFAULT_RAG_CONFIG.rrf_k
    candidates: dict[str, dict] = {}

    for rank, doc_text in enumerate(dense_docs, start=1):
        cid = dense_ids[rank - 1] if rank - 1 < len(dense_ids) else f"dense_{rank}"
        meta = dense_metas[rank - 1] if rank - 1 < len(dense_metas) else {}
        dist = dense_dists[rank - 1] if rank - 1 < len(dense_dists) else 1.0
        candidates[cid] = {
            "doc": doc_text,
            "meta": meta,
            "dist": dist,
            "rrf": 1.0 / (rrf_k + rank),
        }

    # Sparse BM25 ranking + RRF fusion
    if corpus_docs:
        bm25_vals = _bm25_scores(search_text, corpus_docs)
        bm25_ranked = sorted(
            [(idx, score) for idx, score in enumerate(bm25_vals) if score > 0.0],
            key=lambda x: x[1],
            reverse=True,
        )[: max(top_k * 2, 12)]

        for rank, (idx, _score) in enumerate(bm25_ranked, start=1):
            cid = corpus_ids[idx] if idx < len(corpus_ids) else f"bm25_{idx}"
            if cid in candidates:
                candidates[cid]["rrf"] += 1.0 / (rrf_k + rank)
            else:
                candidates[cid] = {
                    "doc": corpus_docs[idx],
                    "meta": corpus_metas[idx] if idx < len(corpus_metas) else {},
                    "dist": 1.5,
                    "rrf": 1.0 / (rrf_k + rank),
                }

    fused = sorted(candidates.values(), key=lambda x: (-x["rrf"], x["dist"]))[:top_k]

    retrieved_docs = [c["doc"] for c in fused]
    retrieved_metas = [c["meta"] for c in fused]
    retrieved_dists = [c["dist"] for c in fused]

    filter_label = document or (documents if documents else "All")
    safe_print(f"[RAG Hybrid Retrieval] Query: '{question}' | Filter: {filter_label} | Count: {len(retrieved_docs)}")
    for i, meta in enumerate(retrieved_metas[:5]):
        dist_val = round(retrieved_dists[i], 4) if i < len(retrieved_dists) else 0
        doc_name = meta.get("document", "Unknown") if meta else "Unknown"
        page_val = meta.get("page", 1) if meta else 1
        chunk_len = len(retrieved_docs[i]) if i < len(retrieved_docs) else 0
        snippet = retrieved_docs[i][:80].replace("\n", " ") if i < len(retrieved_docs) else ""
        safe_print(f"   -> Chunk {i+1} | Doc: {doc_name} | Page: {page_val} | Dist: {dist_val} | Len: {chunk_len} chars | Preview: '{snippet}...'")

    return {
        "documents": [retrieved_docs],
        "metadatas": [retrieved_metas],
        "distances": [retrieved_dists],
    }


@lru_cache(maxsize=1)
def _get_cross_encoder(model_name: str):
    try:
        from sentence_transformers import CrossEncoder
        return CrossEncoder(model_name, local_files_only=True)
    except Exception:
        return None


def rerank_candidates(
    query: str,
    candidates: list[dict],
    config: RAGConfig = DEFAULT_RAG_CONFIG,
) -> list[dict]:
    """
    Rerank retrieved candidates using either a cached CrossEncoder (if enabled and available)
    or a fast multi-signal reranker combining semantic similarity, BM25 overlap,
    exact n-gram phrase hits, and entity/number alignment.
    """
    if not candidates:
        return []

    rerank_fallback = False
    if config.use_cross_encoder:
        try:
            ce = _get_cross_encoder(config.cross_encoder_model)
            if ce is not None:
                pairs = [(query, c["doc"]) for c in candidates]
                ce_scores = ce.predict(pairs)
                for c, s in zip(candidates, ce_scores):
                    c["rerank_score"] = float(1.0 / (1.0 + math.exp(-float(s))))
                    c["rerank_method"] = "cross_encoder"
                return sorted(candidates, key=lambda x: -x["rerank_score"])
            rerank_fallback = True
            print("[Retrieve] CrossEncoder unavailable; falling back to hybrid multi-signal reranker.")
        except Exception as exc:
            rerank_fallback = True
            print(f"[Retrieve] CrossEncoder rerank failed ({exc}); falling back to hybrid multi-signal reranker.")

    q_tokens = _tokenize(query)
    q_bigrams = {f"{q_tokens[i]} {q_tokens[i+1]}" for i in range(len(q_tokens) - 1)}
    q_entities = set(re.findall(r"\b(?:[A-Z]{2,8}|\d+(?:\.\d+)?)\b", query))
    bm25_vals = _bm25_scores(query, [c["doc"] for c in candidates])
    max_bm25 = max(bm25_vals) if bm25_vals else 1.0

    for cand, bm25_val in zip(candidates, bm25_vals):
        doc_text = cand["doc"]
        doc_low = doc_text.lower()
        dist = float(cand.get("distance", cand.get("dist", 0.7)))
        sem_score = 1.0 / (1.0 + max(0.0, dist))
        bm25_norm = (bm25_val / max_bm25) if max_bm25 > 0 else 0.0

        phrase_bonus = 0.12 if q_bigrams and any(bg in doc_low for bg in q_bigrams) else 0.0
        entity_hits = sum(1 for ent in q_entities if ent in doc_text)
        entity_bonus = min(0.12, 0.06 * entity_hits) if q_entities else 0.0

        cand["rerank_score"] = round(0.55 * sem_score + 0.35 * bm25_norm + phrase_bonus + entity_bonus, 4)
        cand["rerank_method"] = "hybrid_fallback" if rerank_fallback else "hybrid"
        if rerank_fallback:
            cand["rerank_fallback"] = True

    return sorted(candidates, key=lambda x: -x["rerank_score"])


def _refine_subquery(sub_q: str) -> str:
    """Strip filler words to produce a focused 2nd-hop keyword/concept query."""
    tokens = _tokenize(sub_q)
    return " ".join(tokens[:8]) if tokens else sub_q


def retrieve_multihop(
    question: str,
    sub_questions: list[str],
    document: str | None = None,
    documents: list[str] | None = None,
    config: RAGConfig = DEFAULT_RAG_CONFIG,
) -> dict:
    """
    Adaptive Multi-Hop Hybrid Retrieval:
    1. Retrieves independently per sub-question using Hybrid Search (Dense + BM25 + RRF).
    2. Deduplicates chunks globally while tracking which sub-questions each chunk supports.
    3. Checks evidence sufficiency per sub-question; runs 1 refined 2nd-hop retrieval
       for any under-supported sub-question (bounded by config.max_hops).
    4. Reranks unified candidates and enforces config.max_total_chunks.
    """
    queries = [q.strip() for q in sub_questions if q and q.strip()][: config.max_subquestions]
    if not queries:
        queries = [question.strip()]

    chunk_map: dict[str, dict] = {}
    subq_best_score: dict[str, float] = {q: 0.0 for q in queries}
    hops_executed = 1

    def _run_hop(query_list: list[str], hop_num: int):
        for sq in query_list:
            res = retrieve_chunks(
                question=sq,
                top_k=config.subquery_top_k,
                document=document,
                documents=documents,
            )
            docs = res.get("documents", [[]])[0]
            metas = res.get("metadatas", [[]])[0]
            dists = res.get("distances", [[]])[0]

            hop_cands = []
            for idx, doc_text in enumerate(docs):
                meta = metas[idx] if idx < len(metas) else {}
                dist = dists[idx] if idx < len(dists) else 1.0
                doc_name = meta.get("document", "Unknown")
                page_num = meta.get("page", 1)
                chunk_num = meta.get("chunk", idx + 1)
                cid = f"{doc_name}_page_{page_num}_chunk_{chunk_num}"
                hop_cands.append({
                    "id": cid,
                    "doc": doc_text,
                    "meta": meta,
                    "distance": dist,
                })

            reranked_hop = rerank_candidates(sq, hop_cands, config=config)
            for c in reranked_hop:
                cid = c["id"]
                r_score = c.get("rerank_score", 0.0)
                if r_score > subq_best_score.get(sq, 0.0):
                    subq_best_score[sq] = r_score
                if cid not in chunk_map:
                    c["hop"] = hop_num
                    c["matched_subquestions"] = [sq]
                    chunk_map[cid] = c
                else:
                    if sq not in chunk_map[cid]["matched_subquestions"]:
                        chunk_map[cid]["matched_subquestions"].append(sq)
                    if r_score > chunk_map[cid].get("rerank_score", 0.0):
                        chunk_map[cid]["rerank_score"] = r_score
                    if c["distance"] < chunk_map[cid]["distance"]:
                        chunk_map[cid]["distance"] = c["distance"]

    _run_hop(queries, hop_num=1)

    # Check sufficiency; run refined 2nd hop only for weak sub-questions if budget allows
    if config.max_hops >= 2 and len(queries) > 1:
        weak_subqs = [
            _refine_subquery(sq)
            for sq in queries
            if subq_best_score.get(sq, 0.0) < config.sufficiency_min_score
        ]
        weak_subqs = [wq for wq in dict.fromkeys(weak_subqs) if wq and wq not in queries]
        if weak_subqs:
            hops_executed = 2
            _run_hop(weak_subqs[:2], hop_num=2)

    reranked_all = rerank_candidates(question, list(chunk_map.values()), config=config)

    # Guarantee each sub-question's best supporting chunk is represented before global truncation
    unified: list[dict] = []
    seen_unified: set[str] = set()
    for sq in queries:
        best_for_sq = next(
            (c for c in reranked_all if sq in c.get("matched_subquestions", []) and c["id"] not in seen_unified),
            None,
        )
        if best_for_sq and len(unified) < config.max_total_chunks:
            unified.append(best_for_sq)
            seen_unified.add(best_for_sq["id"])

    for c in reranked_all:
        if len(unified) >= config.max_total_chunks:
            break
        if c["id"] not in seen_unified:
            unified.append(c)
            seen_unified.add(c["id"])

    safe_print(
        f"[Multi-Hop Retrieval] Queries={len(queries)} | Hops={hops_executed} | "
        f"Unique Chunks={len(chunk_map)} -> Selected={len(unified)}"
    )

    return {
        "documents": [[c["doc"] for c in unified]],
        "metadatas": [[c["meta"] for c in unified]],
        "distances": [[c["distance"] for c in unified]],
        "hops": hops_executed,
        "sub_questions": queries,
        "subq_coverage": subq_best_score,
        "matched_subquestions": [c.get("matched_subquestions", []) for c in unified],
    }
