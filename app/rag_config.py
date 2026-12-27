"""
Centralized configuration for DocuMind-AI Adaptive Multi-Hop RAG Pipeline.
All retrieval, reranking, multi-hop, context-budget, and citation-verification
thresholds are configurable here without hardcoding domain or document rules.
"""
from dataclasses import dataclass


@dataclass(frozen=True)
class RAGConfig:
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
