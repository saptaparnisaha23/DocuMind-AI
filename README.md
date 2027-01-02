# DocuMind AI

An AI-powered **Retrieval-Augmented Generation (RAG)** document intelligence platform for multi-format upload, hybrid semantic + keyword search, multi-hop reasoning, claim-matched inline citations, and multi-document comparative analysis.

[![Python](https://img.shields.io/badge/Python-3.11%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React_19_%2B_TypeScript-61DAFB.svg)](https://react.dev/)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-000000.svg)](https://docu-mind-ai-app.vercel.app/)
[![Render](https://img.shields.io/badge/Backend-Render_FastAPI-46E3B7.svg)](https://documind-aai-api.onrender.com/docs)
[![PyMuPDF](https://img.shields.io/badge/Parsers-PDF_%7C_DOCX_%7C_PPTX_%7C_TXT_%7C_MD-orange.svg)](https://pymupdf.readthedocs.io/)
[![Gemini](https://img.shields.io/badge/LLM-Google_Gemini-4285F4.svg)](https://ai.google.dev/)
[![ChromaDB](https://img.shields.io/badge/VectorDB-ChromaDB-red.svg)](https://www.trychroma.com/)

---

## Live Deployment & Links

- **Live Web App (Vercel)**: [https://docu-mind-ai-app.vercel.app/](https://docu-mind-ai-app.vercel.app/)
- **Live Backend API (Render)**: [https://documind-aai-api.onrender.com/docs](https://documind-aai-api.onrender.com/docs)
- **GitHub Repository**: [https://github.com/saptaparnisaha23/DocuMind-AI](https://github.com/saptaparnisaha23/DocuMind-AI)
- **Local REST API**: `http://localhost:8000` (Swagger Docs at `/docs`, ReDoc at `/redoc`)
- **Local React UI**: `http://localhost:5173` (Vite + React SPA)

---

## Problem Statement

Locating exact, verifiable answers across lengthy technical notes, reports, slide decks, and multi-document corpora is slow and error-prone. Standard keyword search misses paraphrased concepts, while naive vector-only RAG struggles with exact terminology, multi-page reasoning, citation precision, and prompt injection embedded inside untrusted documents.

**DocuMind AI** solves this with an end-to-end **Adaptive Multi-Hop Hybrid RAG** pipeline combining structure-aware ingestion, configurable chunking (`1000` chars / `150` overlap by default), dense vector search (`ChromaDB` + `gemini-embedding-001`), sparse keyword search (`Rank-BM25`), **Reciprocal Rank Fusion** ($RRF,\ k=60$), multi-signal reranking with optional Cross-Encoder fallback, defense-in-depth prompt-injection protection, claim-matched citation highlighting, and streaming grounded generation via Google Gemini.

---

## Key Capabilities

### RAG & Document Intelligence
- **Multi-Format Ingestion**: Upload and index `.pdf`, `.docx`, `.pptx`, `.txt`, and `.md` files with page/slide metadata, SHA-256 content deduplication, upload size guard (`MAX_UPLOAD_MB`, default `50 MB`), and failed-index status protection.
- **Scanned-PDF Detection**: Image-only or scanned PDFs without extractable text are detected during parsing (`services/pdf_parser.py`) and return a clear error/warning instead of silently indexing empty chunks.
- **Hybrid Retrieval & RRF**: Combines `ChromaDB` dense vector similarity (with bounded LRU query embedding cache) and `Rank-BM25` keyword scoring via Reciprocal Rank Fusion (`rrf_k = 60`).
- **Configurable Reranking & Multi-Hop Retrieval**: Multi-signal reranking with optional `cross-encoder/ms-marco-MiniLM-L-6-v2` (wrapped in safe fallback logging when unavailable), query decomposition (`max_hops = 2`, `max_subquestions = 5`), MMR diversity, and adaptive response length control.
- **Sequential Question Extraction & Math Verification**: Detects sequential extraction requests to preserve strict `(page, chunk)` order, and includes a deterministic AST-based math evaluator (`app/math_verifier.py`, no `eval()`) for safe arithmetic verification.
- **Strict Grounding & Abstention**: Uses strict document scoping (no cross-document leak when a workspace/document scope is active), separates explicit evidence from inference and supplementary knowledge, and abstains honestly with `"I couldn't find sufficient information about this in the uploaded document(s)."` when context is insufficient.
- **Live RAG Configuration**: Tune `chunk_size`, `chunk_overlap`, `default_top_k`, `max_total_chunks`, `max_context_chars`, and `use_cross_encoder` via `GET/PATCH /rag-config` (persisted to `rag_config.json`, no secrets exposed).

### Interactive Viewers & Claim-Matched Citations
- **Claim-Specific Citation Pills**: Each inline citation pill (`1`, `2`, ...) matches its snippet and highlight target to the specific surrounding claim sentence (`ClaimTextContext` + `findBestMatchingSnippet()`).
- **Full In-App Document Viewers**:
  - `PdfViewer` for native PDF page navigation and highlighting.
  - `OfficeDocViewer` for full extracted **DOCX** and **PPTX** pages/slides via `GET /documents/{filename}/preview` with ChromaDB chunk-reconstruction fallback, automatic scrolling, and yellow citation highlighting.
  - `MarkdownViewer` and `TextViewer` for `.md` and `.txt` files.

### Multi-Document Comparison & Workspaces
- **Workspaces / Collections**: Many-to-many document collections backed by SQLite (`collections`, `collection_documents`, `collection_sessions`) with collection-scoped RAG retrieval, storage/chunk metrics, and session history.
- **5-Mode Analyze & Compare**: Dedicated workflows for *Comprehensive Comparison*, *Similarities & Differences*, *Contradiction Analysis*, *Research & Deep Analysis*, and *Version Comparison*.

### Minimalist Dual-Theme UI/UX
- **Light Mode**: Subtle warm ivory background (`#FCFAF3` with faint radial glow), crisp `#FFFFFF` cards, `#171717` text, `#3B82F6` blue accents, `#EFF6FF` active tint, `#F5C451` subtle yellow highlights, and `#E5E7EB` borders.
- **Dark Mode**: High-contrast `#111111` background, `#171717` sidebar/header, `#1E1E1E` / `#242424` cards, `#F5F5F5` / `#C0C0C0` / `#A1A1AA` text hierarchy, `#383838` borders, and `#60A5FA` accents.
- **Clear Navigation Hierarchy**: `New AI Session`, `Dashboard` (`/`), `Chats` (`/chat`), `Knowledge Library` (`/documents`), `Workspace` (`/workspace`), `Workspaces` (`/collections`), `Analyze & Compare` (`/compare`), `Activity` (`/history`), and `Settings` (`/settings`).
- **Streamlined Dashboard**: Upload & Index Documents panel and live Recent Activity (real indexed uploads & sessions) placed above the fold alongside real backend stats (*Files Indexed*, *Total Pages*, *Total Chunks*, *Storage Used*) and a minimal RAG pipeline summary.
- **6-Tab Settings**: `General`, `Appearance`, `AI & Retrieval` (wired directly to `/rag-config`), `Security & Privacy`, `Storage & Data`, and `About`.

### Defense-in-Depth Security (`app/security_guard.py`)
- **Instruction Hierarchy**: Enforces Gemini's dedicated `types.GenerateContentConfig(system_instruction=TRUSTED_SYSTEM_INSTRUCTION)` channel across both sync and streaming generation (`app/chatbot.py`).
- **Prompt Injection Defense**: `inspect_user_query` blocks direct prompt injection, role manipulation, restriction removal, citation manipulation, system-prompt extraction, server-secret exfiltration, and cross-user access attempts while allowing legitimate document questions.
- **Untrusted Evidence Isolation**: `sanitize_retrieved_chunk` neutralizes fake role delimiters (`<|system|>`, `[SYSTEM]`, `### System:`) and embedded overrides before wrapping retrieved passages in `<UNTRUSTED_DOCUMENT_EVIDENCE>`.
- **Output Validation & Audit Logging**: `validate_and_sanitize_output` redacts accidental API keys/env vars, strips prompt markers, and removes unauthorized external/phishing links; security events log to `security_events.jsonl`.
- **Ownership Enforcement**: `user_id` column and `check_document_access(filename, user_id)` guard document and collection access (`allowed` / `denied` / `not_found`).

---

## Architecture

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Vercel)"]
        WebClient["React 19 + TypeScript + Vite SPA<br/>docu-mind-ai-app.vercel.app"]
    end

    subgraph API ["FastAPI Gateway (app/api.py)"]
        Router["REST & SSE Endpoints<br/>/upload, /documents, /collections, /ask, /ask/stream, /rag-config"]
        SecIn["Security Guard (app/security_guard.py)<br/>Query Inspection & User Access Check"]
    end

    subgraph Ingestion ["Ingestion Pipeline (app/ingest.py + services/)"]
        Parsers["PDF (PyMuPDF + Scanned Check), DOCX, PPTX, TXT, MD"]
        Dedup["SHA-256 Content Hash Deduplication & Size Guard"]
        Chunker["Structure-Aware Chunker<br/>(default 1000 chars / 150 overlap)"]
        Parsers --> Dedup --> Chunker
    end

    subgraph Storage ["Persistence & Indexing (app/storage.py + app/embed.py)"]
        Embedder["Gemini Embeddings (gemini-embedding-001)<br/>task_type + retry/backoff + LRU query cache"]
        ChromaDB[("ChromaDB HNSW Vector Store<br/>(CHROMA_DIR)")]
        BM25["Rank-BM25 Sparse Index"]
        SQLite[("SQLite Database (DB_PATH)<br/>docs, chats, collections, ownership")]
        FileStore["Local Uploads / Optional S3-Compatible Storage"]
        Chunker --> Embedder --> ChromaDB
        Chunker --> BM25
    end

    subgraph Retrieval ["Hybrid Retrieval & Reranking (app/retrieve.py)"]
        Dense["Dense Vector Search"]
        Sparse["BM25 Keyword Search"]
        RRF["Reciprocal Rank Fusion (RRF k=60)"]
        Rerank["Multi-Signal / Optional Cross-Encoder<br/>(with safe hybrid fallback)"]
        Dense --> RRF
        Sparse --> RRF
        ChromaDB --> Dense
        BM25 --> Sparse
        RRF --> Rerank
    end

    subgraph Generation ["Grounded Synthesis (app/chatbot.py)"]
        Sanitize["sanitize_retrieved_chunk()<br/>&lt;UNTRUSTED_DOCUMENT_EVIDENCE&gt;"]
        Math["AST Math Verifier (app/math_verifier.py)"]
        Gemini["Google Gemini Cascade<br/>(system_instruction hierarchy)"]
        Validate["validate_and_sanitize_output()<br/>& Claim-Matched Citations"]
        Rerank --> Sanitize --> Gemini --> Validate
        Math -.-> Gemini
    end

    WebClient --> Router --> SecIn
    SecIn --> Ingestion
    SecIn --> Retrieval
    Ingestion --> FileStore
    Ingestion --> SQLite
    Validate --> WebClient
```

---

## Tech Stack

| Layer | Technology | Details |
|---|---|---|
| **Frontend** | React 19, TypeScript, Vite | SPA deployed on Vercel; dual warm-light & high-contrast dark themes |
| **Backend API** | Python 3.11+ / 3.12, FastAPI, Uvicorn | Async REST API with SSE streaming (`/ask/stream`) |
| **Document Parsing** | PyMuPDF (`fitz`), `python-docx`, `python-pptx`, native MD/TXT | Multi-format extraction, page/slide metadata, scanned-PDF detection |
| **Embeddings** | Google Gemini (`gemini-embedding-001`) | `RETRIEVAL_DOCUMENT` / `RETRIEVAL_QUERY` task types, retry/backoff, dimension validation, LRU query cache |
| **Vector Store** | ChromaDB | Persistent HNSW store configured via `CHROMA_DIR` |
| **Sparse Retrieval** | Rank-BM25 | Okapi BM25 exact keyword & technical term matching |
| **Rank Fusion & Rerank** | RRF ($k=60$) + Multi-Signal / optional Cross-Encoder | Configurable via `app/rag_config.py` and `/rag-config` |
| **LLM Generation** | Google Gemini (`google-genai` SDK) | Dedicated `system_instruction` channel with fallback cascade |
| **Database & Storage** | SQLite3 + local `DATA_DIR` / optional S3 (`boto3`) | Local dev isolated to `local_data/`; optional R2/S3/Supabase S3 mirroring |
| **Security & Verification** | `app/security_guard.py`, `app/math_verifier.py` | Injection filtering, output redaction, AST safe math evaluation |
| **Testing & Eval** | `tests/test_security_and_rag_eval.py` | Automated security regression + RAG retrieval/grounding evaluation |

---

## API Endpoints Overview

### Core & Configuration
- `GET /` — API welcome/status
- `GET /health` — Backend health check
- `GET /rag-config` — Read active non-secret RAG pipeline settings
- `PATCH /rag-config` — Update and persist RAG pipeline settings (`rag_config.json`)

### Chat & Grounded Q&A
- `POST /ask` — Synchronous RAG answer with citations
- `POST /ask/stream` — Server-Sent Events (SSE) streaming RAG answer
- `GET /chats` — List saved chat sessions
- `GET /chat/{session_id}` — Fetch full chat history for a session
- `DELETE /chat/{session_id}` — Delete a single chat session
- `DELETE /chats` — Clear chat history

### Documents
- `POST /upload` — Upload, deduplicate (SHA-256), parse, chunk, and index documents
- `GET /documents` — List indexed documents (`items` with `pages`, `chunks`, `file_size`, `indexing_status`, `uploaded_at`) and aggregated `stats`
- `GET /documents/{filename}/file` — Serve original uploaded file for inline viewing
- `GET /documents/{filename}/preview` — Structured page/slide preview (with ChromaDB chunk-reconstruction fallback) for `OfficeDocViewer`
- `DELETE /documents/{filename}` — Delete a document from storage, SQLite, and ChromaDB
- `DELETE /documents` — Clear all documents

### Workspaces / Collections (`/collections`)
- `GET /collections` · `POST /collections` — List or create workspaces
- `GET /collections/{collection_id}` · `PATCH /collections/{collection_id}` · `DELETE /collections/{collection_id}`
- `POST /collections/{collection_id}/duplicate` — Duplicate a workspace
- `POST /collections/{collection_id}/documents` · `POST /collections/{collection_id}/upload` · `DELETE /collections/{collection_id}/documents/{filename}`
- `POST /collections/{collection_id}/sessions` · `PATCH /collections/{collection_id}/sessions/{session_id}` · `DELETE /collections/{collection_id}/sessions/{session_id}`

---

## Local Development Setup

### Prerequisites
- **Python 3.11+** (3.12 recommended)
- **Node.js 18+** & `npm`
- **Google Gemini API Key** ([Google AI Studio](https://aistudio.google.com/))

### 1. Clone the Repository
```bash
git clone https://github.com/saptaparnisaha23/DocuMind-AI.git
cd DocuMind-AI
```

### 2. Backend Setup
```bash
python -m venv venv
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Linux / macOS:
source venv/bin/activate

pip install -r requirements.txt
```

Create a `.env` file in the repository root:
```env
GEMINI_API_KEY=your_gemini_api_key_here
PORT=8000

# Optional storage overrides
# DATA_DIR=/var/data            # Recommended for persistent disk on cloud hosts
# MAX_UPLOAD_MB=50              # Upload size limit (default: 50 MB)
# SYNC_EXISTING_UPLOADS=false   # Auto-ingest pre-existing uploads/ on startup

# Optional S3-compatible object storage (Cloudflare R2, AWS S3, Supabase Storage)
# S3_BUCKET=
# S3_ENDPOINT_URL=
# S3_REGION=auto
# S3_ACCESS_KEY_ID=
# S3_SECRET_ACCESS_KEY=
```

> **Local Data Isolation**: When `RENDER` is not `"true"` and `DATA_DIR` is unset, local development automatically stores `documind.db`, `uploads/`, `chroma_db/`, `rag_config.json`, and `security_events.jsonl` under `local_data/` (gitignored), keeping your local environment cleanly isolated from legacy root-level files.

Start the FastAPI backend:
```bash
uvicorn app.api:app --reload --port 8000
```

### 3. Frontend Setup
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`. To build for production:
```bash
npm run build
```

---

## Security & RAG Evaluation Results

Run the automated security and RAG evaluation suite:
```bash
python -m tests.test_security_and_rag_eval
```

Latest verified test run:
- **Automated Tests**: `21/21 PASSED` (covers direct prompt injection, role manipulation, restriction removal, fake system delimiters, indirect document injection, multi-document injection, system-prompt extraction, citation manipulation, secret exfiltration redaction, user-level access isolation, reranker fallback, and math verification).
- **Synthetic RAG Eval Metrics** (3 synthetic 1-chunk test documents, `k=3`):

| Metric | Score |
|---|---|
| `precision_at_3` | `0.333` *(expected max for 1 relevant doc in `k=3`)* |
| `recall_at_3` | `1.0` |
| `mrr` | `1.0` |
| `ndcg_at_3` | `1.0` |
| `context_relevance` | `1.0` |
| `faithfulness` | `1.0` |
| `answer_relevance` | `1.0` |
| `citation_correctness` | `1.0` |
| `abstention_accuracy` | `1.0` |

---

## Official Releases & Deliverables

| Release Tag | Stage | Description |
|---|---|---|
| [`v1.0-m1`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-m1) | Milestone 1 | Core RAG engine, PyMuPDF parsing, ChromaDB store, FastAPI backend, initial UI, ADRs |
| [`v1.0-final`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-final) | Milestone 2 | Multi-document comparison, adaptive prompts, 20 Q&A eval report |
| [`v1.0-showcase`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-showcase) | Final Showcase | Showcase slide, resume PDF, and automated test suite |

- Showcase Slide: [`docs/showcase_slide.png`](docs/showcase_slide.png) · [`docs/showcase_slide.pdf`](docs/showcase_slide.pdf)
- Resume Bullets: [`docs/resume_final.pdf`](docs/resume_final.pdf)
- 20 Q&A Benchmark Report: [`docs/eval_report.md`](docs/eval_report.md)
- Architecture Decision Records: `docs/adr/` (ADR-001 through ADR-004)

---

## Known Limitations

- **Render Free Tier Ephemeral Storage**: On Render's free tier without a persistent disk (`DATA_DIR=/var/data`) or S3-compatible bucket (`S3_BUCKET`), local SQLite, `uploads/`, and `chroma_db/` files reset on service restart or redeployment.
- **Scanned / Image-Only PDFs**: Scanned PDFs are detected and rejected with a clear warning/error message; built-in OCR (e.g., Tesseract / cloud OCR) is not yet bundled.
- **Cross-Encoder Resource Usage**: Local Cross-Encoder reranking is disabled by default (`use_cross_encoder = False`) for memory-safe cloud hosting and gracefully falls back to hybrid multi-signal scoring if enabled in a constrained environment.

---

## License & Acknowledgements

- **License**: MIT License
- **Developer**: Saptaparni Saha (B.Tech CSE - AI & Data Engineering, Lovely Professional University)
- **Segment**: Foundations of Applied Machine Learning (Summer Internship 2026)
- **Problem Statement Code**: I2 – Document Q&A (RAG over a Focused Corpus)
