# Saptaparni Saha — Final Resume

**B.Tech Computer Science & Engineering (AI & Data Engineering)**  
Lovely Professional University | [GitHub Profile](https://github.com/saptaparnisaha23) | [Live Project (Vercel)](https://docu-mind-ai-ruddy.vercel.app/)  

---

## Technical Project: DocuMind-AI (Enterprise RAG Platform)

- **Architected Adaptive Multi-Hop Hybrid RAG Engine:** Engineered a full-stack Retrieval-Augmented Generation platform using PyMuPDF/DOCX/PPTX ingestion, SentenceTransformers & Gemini embeddings, ChromaDB HNSW vector store, BM25 keyword search, and Reciprocal Rank Fusion ($RRF\ k=60$) with SSE streaming.
- **Implemented Document-Depth & Evidence-Boundary Grounding:** Built `assess_context_depth()` and `verify_claims_and_citations()` in FastAPI to distinguish explicit document evidence, reasonable inference, and supplementary general knowledge—preventing syllabus hallucination and stripping unsupported citations.
- **Engineered Workspaces & 5-Mode Comparative Analysis:** Built SQLite many-to-many Collections with strict collection-scoped RAG isolation and a 5-mode Analyze & Compare engine (*Comprehensive*, *Similarities & Differences*, *Contradiction Analysis*, *Research & Deep Analysis*, *Version Comparison*).
- **Shipped Production React/Vercel SPA & Auth:** Migrated UI to React 19 + TypeScript + Vite (deployed on Vercel) with interactive PDF citation highlighting, JWT/Google OAuth, 3-step Gmail SMTP OTP reset, and automated E2E regression suites (`12/12` collection checks, `5/5` multi-domain grounding checks).

---

## Core Technical Skills

- **GenAI & RAG:** Adaptive Multi-Hop RAG, ChromaDB HNSW, Rank-BM25, Reciprocal Rank Fusion (RRF), Google Gemini API, SentenceTransformers, Evidence-Boundary Grounding.
- **Backend & Web Development:** React 19, TypeScript, Vite, Tailwind CSS v4, FastAPI, Python 3.11+, PyMuPDF (`fitz`), SQLite3, SSE Streaming, JWT / Google OAuth / SMTP OTP.
- **DevOps & Testing:** Vercel Deployment, GitHub, FastAPI TestClient E2E Suites, Docker, Architecture Decision Records (ADRs).
