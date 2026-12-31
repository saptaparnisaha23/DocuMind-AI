"""
Centralized configuration for DocuMind-AI Adaptive Multi-Hop RAG Pipeline.
All retrieval, reranking, multi-hop, context-budget, and citation-verification
thresholds are configurable here without hardcoding domain or document rules.
"""
from __future__ import annotations

import json
from dataclasses import asdict, dataclass
from pathlib import Path

from app.storage import DATA_DIR

RAG_CONFIG_PATH = Path(DATA_DIR) / "rag_config.json"


@dataclass
class RAGConfig:
    # Chunking
    chunk_size: int = 1000
    chunk_overlap: int = 150

    # Hybrid Retrieval & RRF
    rrf_k: int = 60
    default_top_k: int = 6
    subquery_top_k: int = 4
    dense_candidate_multiplier: int = 2
    min_dense_candidates: int = 12

    # Adaptive Multi-Hop Settings
    max_hops: int = 2
    max_subquestions: int = 5
    max_total_chunks: int = 10
    max_context_chars: int = 15000
    sufficiency_min_score: float = 0.42

    # Relevance & Deduplication Thresholds
    min_keyword_score: float = 0.05
    min_semantic_score: float = 0.38
    dedup_jaccard_threshold: float = 0.75

    # Reranking
    use_cross_encoder: bool = False
    cross_encoder_model: str = "cross-encoder/ms-marco-MiniLM-L-6-v2"

    # Citation Verification
    min_claim_support_overlap: float = 0.15


DEFAULT_RAG_CONFIG = RAGConfig()


def _load_persisted_rag_config() -> None:
    if not RAG_CONFIG_PATH.exists():
        return
    try:
        saved = json.loads(RAG_CONFIG_PATH.read_text(encoding="utf-8"))
        if isinstance(saved, dict):
            for key in ("chunk_size", "chunk_overlap", "default_top_k", "max_total_chunks", "max_context_chars", "use_cross_encoder"):
                if key in saved:
                    setattr(DEFAULT_RAG_CONFIG, key, saved[key])
    except Exception:
        pass


_load_persisted_rag_config()


def get_public_rag_config() -> dict:
    return {
        "chunk_size": DEFAULT_RAG_CONFIG.chunk_size,
        "chunk_overlap": DEFAULT_RAG_CONFIG.chunk_overlap,
        "default_top_k": DEFAULT_RAG_CONFIG.default_top_k,
        "min_dense_candidates": DEFAULT_RAG_CONFIG.min_dense_candidates,
        "max_total_chunks": DEFAULT_RAG_CONFIG.max_total_chunks,
        "max_context_chars": DEFAULT_RAG_CONFIG.max_context_chars,
        "rrf_k": DEFAULT_RAG_CONFIG.rrf_k,
        "use_cross_encoder": DEFAULT_RAG_CONFIG.use_cross_encoder,
        "retrieval_method": "Hybrid (Dense Vector + Okapi BM25 + RRF)",
    }


def update_rag_config(updates: dict) -> dict:
    if "chunk_size" in updates and updates["chunk_size"] is not None:
        DEFAULT_RAG_CONFIG.chunk_size = max(300, min(3000, int(updates["chunk_size"])))
    if "chunk_overlap" in updates and updates["chunk_overlap"] is not None:
        DEFAULT_RAG_CONFIG.chunk_overlap = max(0, min(DEFAULT_RAG_CONFIG.chunk_size // 2, int(updates["chunk_overlap"])))
    if "default_top_k" in updates and updates["default_top_k"] is not None:
        DEFAULT_RAG_CONFIG.default_top_k = max(2, min(20, int(updates["default_top_k"])))
    if "max_total_chunks" in updates and updates["max_total_chunks"] is not None:
        DEFAULT_RAG_CONFIG.max_total_chunks = max(2, min(25, int(updates["max_total_chunks"])))
    if "max_context_chars" in updates and updates["max_context_chars"] is not None:
        DEFAULT_RAG_CONFIG.max_context_chars = max(4000, min(40000, int(updates["max_context_chars"])))
    if "use_cross_encoder" in updates and updates["use_cross_encoder"] is not None:
        DEFAULT_RAG_CONFIG.use_cross_encoder = bool(updates["use_cross_encoder"])

    try:
        RAG_CONFIG_PATH.parent.mkdir(parents=True, exist_ok=True)
        RAG_CONFIG_PATH.write_text(json.dumps(asdict(DEFAULT_RAG_CONFIG), indent=2), encoding="utf-8")
    except Exception:
        pass
    return get_public_rag_config()
