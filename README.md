# 🚀 DocuMind-AI

An AI-powered Retrieval-Augmented Generation (RAG) platform enabling semantic search, multi-provider LLM answer synthesis, inline citations, and multi-document comparative analysis over PDF corpora.

[![Python](https://img.shields.io/badge/Python-3.11%2B-blue.svg)](https://www.python.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-0.109%2B-009688.svg)](https://fastapi.tiangolo.com/)
[![React](https://img.shields.io/badge/Frontend-React_19_%2B_TypeScript-61DAFB.svg)](https://react.dev/)
[![Vercel](https://img.shields.io/badge/Deployed-Vercel-000000.svg)](https://docu-mind-ai-app.vercel.app/)
[![Render](https://img.shields.io/badge/Backend-Render_FastAPI-46E3B7.svg)](https://documind-aai-api.onrender.com/docs)
[![PyMuPDF](https://img.shields.io/badge/Parser-PyMuPDF_%7C_DOCX_%7C_PPTX-orange.svg)](https://pymupdf.readthedocs.io/)
[![Gemini](https://img.shields.io/badge/LLM-Google_Gemini-4285F4.svg)](https://ai.google.dev/)
[![ChromaDB](https://img.shields.io/badge/VectorDB-ChromaDB-red.svg)](https://www.trychroma.com/)

---

## Live Deployment & Links

- **Live Web App (Vercel)**: [https://docu-mind-ai-app.vercel.app/](https://docu-mind-ai-app.vercel.app/)
- **Live Backend API (Render)**: [https://documind-aai-api.onrender.com/docs](https://documind-aai-api.onrender.com/docs)
- **GitHub Repository**: [https://github.com/saptaparnisaha23/DocuMind-AI](https://github.com/saptaparnisaha23/DocuMind-AI)
- **Local REST API**: `http://localhost:8000` (FastAPI Backend Server & Swagger Docs at `/docs`)
- **Local React UI**: `http://localhost:5173` (Vite + React SPA)

---

## 🏷️ Official Releases & Project Deliverables

| Release Tag | Stage Title | Description & Artifact Links |
|---|---|---|
| **[`v1.0-m1`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-m1)** | Milestone 1 (Alpha Build) | Core working RAG engine, PyMuPDF parsing, ChromaDB HNSW store, FastAPI backend, initial Streamlit UI, 3 ADRs. |
| **[`v1.0-final`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-final)** | Milestone 2 (Final Build) | Multi-Document Comparison engine, adaptive prompt response levels, 20 Q&A eval report, reflection piece, 3rd year roadmap. |
| **[`v1.0-showcase`](https://github.com/saptaparnisaha23-byte/DocuMind-AI/releases/tag/v1.0-showcase)** | Part 3 (Final Showcase & Submission) | Production Streamlit Cloud deployment, zero white-page rerun optimizations, resume PDF, showcase slide PNG/PDF, and test suite. |

### 📄 Milestone & Release PDF/PNG Assets
- 📊 **Showcase Slide (PNG)**: [`docs/showcase_slide.png`](docs/showcase_slide.png)
- 📄 **Showcase Slide (PDF)**: [`docs/showcase_slide.pdf`](docs/showcase_slide.pdf)
- 📝 **Resume Bullets (PDF)**: [`docs/resume_final.pdf`](docs/resume_final.pdf)
- 📈 **20 Q&A Benchmark Report**: [`docs/eval_report.md`](docs/eval_report.md)

---

## 📌 Problem Statement

Reading and locating specific information inside long PDF documents (e.g., technical specifications, legal contracts, research papers) is time-consuming and inefficient. Traditional keyword searches fail when user queries use different phrasing or conceptual terminology than the source document.

**DocuMind-AI** solves this by implementing an end-to-end Retrieval-Augmented Generation (RAG) pipeline. It extracts text and structural elements from PDF files using PyMuPDF, splits the text into 500-character semantic chunks with 50-character overlap, generates dense vector embeddings using Sentence Transformers (`all-MiniLM-L6-v2`) and Google Gemini Embeddings (`gemini-embedding-001`) to support memory-safe cloud deployment, indexes them in ChromaDB alongside an in-memory BM25 sparse index, and combines search results via Reciprocal Rank Fusion ($RRF\ k=60$). Retrieved chunks are passed as context to Google Gemini to synthesize grounded answers backed by chunk-level source citations and PDF page previews.

---

## Key Capabilities (v2.0)

- **Multi-Format Knowledge Library**: Upload and index `.pdf`, `.docx`, `.pptx`, `.txt`, and `.md` files (`services/` + `app/ingest.py`) with page/slide metadata and interactive in-app document viewer (`PdfViewer`, `OfficeDocViewer`, `MarkdownViewer`, `TextViewer`).
- **Adaptive Multi-Hop Hybrid RAG**: Combines ChromaDB dense vector search, Rank-BM25 sparse keyword search, Reciprocal Rank Fusion (`RRF k=60`), MMR diversity selection, query decomposition, and SSE token streaming (`/ask/stream`).
- **Source Grounding & Evidence Boundaries**: Dynamically detects outline/syllabus vs. detailed sources (`assess_context_depth`), distinguishes explicit document evidence (`[Citation X]`), reasonable inference, and supplementary general knowledge, and runs claim-level citation verification (`verify_claims_and_citations`).
- **Workspaces & Collections**: Full many-to-many document collections in SQLite (`collections`, `collection_documents`, `collection_sessions`) with strict collection-scoped RAG retrieval, real storage/chunk insights, and collection-specific chat history.
- **5-Mode Analyze & Compare**: Dedicated analysis pipelines for *Comprehensive Comparison*, *Similarities & Differences*, *Contradiction Analysis*, *Research & Deep Analysis*, and *Version Comparison*.
- **Authentication & Gmail OTP**: JWT email/password auth, Google OAuth, 3-step Gmail SMTP OTP password reset (`/auth/forgot-password` → `/auth/verify-otp` → `/auth/reset-password`), and background login email notifications.
- **Minimal Monochrome UI**: Crisp Jet Black Dark Mode and high-contrast Light Mode across all pages.

---

## 🏗️ Architecture Diagram

The system uses a 5-tier architecture connecting the React 19 + TypeScript frontend (deployed on Vercel), FastAPI REST & SSE streaming gateway, multi-format chunking & ingestion pipeline, hybrid HNSW vector + BM25 keyword index, and adaptive Gemini LLM engine.

```mermaid
flowchart TD
    subgraph Client ["Client Layer (Vercel)"]
        WebClient["React 19 + TypeScript + Vite SPA (docu-mind-ai-app.vercel.app)"]
    end

    subgraph API ["REST API Layer"]
        FastAPIApp["FastAPI Server (app/api.py)"]
    end

    subgraph Ingestion ["PDF Ingestion & Processing (app/ingest.py)"]
        PyMuPDFParser["PyMuPDF (fitz) Extractor"]
        TableImageProc["Markdown Table Finder & Image Marker"]
        Chunker["Recursive Text Chunker (500 chars / 50 overlap)"]
        PyMuPDFParser --> TableImageProc --> Chunker
    end

    subgraph Storage ["Hybrid Indexing Layer (app/embed.py)"]
        DenseEmbed["Sentence Transformers / Gemini Embeddings"]
        ChromaDBStore[("ChromaDB Vector Store (Persistent HNSW)")]
        BM25Index["Rank-BM25 Sparse Index"]
        Chunker --> DenseEmbed --> ChromaDBStore
        Chunker --> BM25Index
    end

    subgraph Search ["Hybrid Search Engine (app/retrieve.py)"]
        UserQuery["User Query"]
        DenseSearch["Dense Vector Cosine Similarity"]
        SparseSearch["BM25 Keyword & Acronym Search"]
        RRFEngine["Reciprocal Rank Fusion (RRF k=60)"]
        
        UserQuery --> DenseSearch
        UserQuery --> SparseSearch
        ChromaDBStore --> DenseSearch
        BM25Index --> SparseSearch
        DenseSearch --> RRFEngine
        SparseSearch --> RRFEngine
    end

    subgraph LLM ["Generation & Fallback Engine (app/chatbot.py)"]
        RRFEngine --> GroundedContext["Top-k Grounded Context Chunks"]
        GroundedContext --> FallbackCascade{"Multi-Provider Fallback Cascade"}
        FallbackCascade -->|Primary| Gem25Flash["Google Gemini 2.5 Flash"]
        FallbackCascade -->|429 Fallback| Gem15Flash["Google Gemini 1.5 Flash"]
        FallbackCascade -->|Offline Fallback| OfflineMock["Local SQLite & Document Extractor"]
    end

    subgraph Output ["Answer Output"]
        Gem25Flash --> FinalAns["Grounded Answer + Page & Chunk Citations"]
        Gem15Flash --> FinalAns
        OfflineMock --> FinalAns
    end

    WebClient --> FastAPIApp
    FastAPIApp --> Ingestion
    FastAPIApp --> Search
    Search --> LLM
    Output --> WebClient
```

---

## 🛠 Tech Stack

| Component Layer | Tool / Technology | Version / Specification | Rationale & Usage |
|---|---|---|---|
| **Core Runtime** | Python | 3.10+ / 3.12 | Primary language for NLP pipeline, vector calculations, and web servers |
| **PDF Extraction** | PyMuPDF (`fitz`) | 1.23+ | Ultra-fast C-extension PDF text extraction, markdown table detection, page tracking |
| **Text Segmentation** | Custom Recursive Chunker | 500 chars / 50 overlap | Retains cohesive paragraph context while preventing semantic dilution |
| **Dense Embeddings** | Sentence Transformers / Gemini | `all-MiniLM-L6-v2` / `gemini-embedding-001` | 384d / 768d dense vectors for high-precision semantic similarity search |
| **Vector DB** | ChromaDB | 0.4+ | Persistent HNSW vector database with metadata filtering by document and page |
| **Sparse Index** | Rank-BM25 | 0.2.2 | BM25 algorithm for exact keyword and acronym matching |
| **Rank Fusion** | Reciprocal Rank Fusion | RRF ($k=60$) | Combines dense vector similarity scores and BM25 sparse keyword rankings |
| **Primary LLM** | Google Gemini API | `gemini-2.5-flash` / `gemini-1.5-flash` | Context-grounded factual answer generation with low latency |
| **Fallback LLM Tier** | Gemini Cascade | `gemini-2.0-flash` → `gemini-1.5-flash` | Cascades automatically on HTTP 429 quota limits or rate limit spikes |
| **Backend API** | FastAPI + Uvicorn | 0.109+ | Async REST API service (`/upload`, `/query`, `/chats`, `/documents`) |
| **Web Interface** | React (Upcoming) | Modern Single-Page App | Modular frontend located in `frontend/` (replacing legacy Streamlit UI) |
| **Database** | SQLite3 | Native | Persistent storage for user sessions, chat histories, and rename metadata |
| **Testing** | Pytest | 8.0+ | Automated test suite across RAG pipeline modules |

---

## ⚙️ Quickstart

### Prerequisites

- **Python 3.10+** (Python 3.12 recommended)
- **Google Gemini API Key** ([Get an API Key](https://aistudio.google.com/))

### Step 1: Clone the Repository

```bash
git clone https://github.com/saptaparnisaha23-byte/DocuMind-AI.git
cd DocuMind-AI
```

### Step 2: Set Up Virtual Environment & Dependencies

```bash
# Create virtual environment
python -m venv venv

# Activate virtual environment
# Windows (PowerShell):
.\venv\Scripts\Activate.ps1
# Linux / macOS:
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt
```

### Step 3: Configure Environment Variables

Create a `.env` file in the root directory:

```env
GEMINI_API_KEY=your_gemini_api_key_here
GEMINI_MODEL=gemini-2.5-flash
PORT=8000
```

### Step 4: Run the FastAPI Backend Server

```bash
uvicorn app.api:app --reload --port 8000
```
Access the interactive REST API Swagger Docs at `http://localhost:8000/docs` or `http://localhost:8000/redoc`.

*(Note: Modern React frontend will be located in `frontend/`)*

### Step 5: Run Automated Tests

```bash
pytest
```

---

## 📊 Data Sources

DocuMind-AI operates over PDF document corpora uploaded dynamically by users or stored in `data/pdfs/` and `uploads/`.

- **Supported Input Format**: `.pdf` (text-based PDFs, research papers, legal documents, formatted tables).
- **Indexed Metadata**: `document_name`, `page` (1-indexed page number), `chunk_id`, `upload_time`.

---

## 📑 ADRs (Architecture Decision Records)

All core architecture decisions are documented in `docs/adr/`:

- **ADR-001**: Selection of ChromaDB as Vector Database
- **ADR-002**: Google Gemini as Primary LLM Provider
- **ADR-003**: Source Citation Engine for Answer Transparency
- **ADR-004**: Reciprocal Rank Fusion (RRF) & Hybrid Search Engine

---

## ✨ Mini-Extension

DocuMind-AI includes two major mini-extensions that go beyond standard single-file RAG tutorials:

1. **Multi-Document Comparative Analysis Engine**:
   - Enables querying across single documents or an entire document collection.
   - Provides structured document summaries, key takeaway bullet points, and multi-document comparison summaries.

2. **Resilient LLM Fallback Cascade & Standalone Mode**:
   - Automatically detects HTTP 429 quota limits or offline backend status and cascades across model tiers or operates seamlessly in standalone mode using local SQLite and ChromaDB.

---

## ⚠️ Known Limitations

- **Streamlit Cloud Performance:** While the application functions correctly on localhost, the deployed Streamlit Cloud version may experience full-page reruns and occasional UI flickering due to Streamlit's execution model and cloud resource limitations. Core RAG functionality, document ingestion, retrieval, and citation generation continue to work as intended.

- **Scanned Image PDFs:** The current version supports text-based PDFs. Image-only or scanned PDFs require OCR preprocessing before ingestion.

- **Large PDF Processing:** Uploading and indexing very large documents (200+ pages) may take additional time because embeddings are generated on the CPU.

- **Cloud Resource Constraints:** Free-tier cloud environments provide limited CPU and memory resources, which can affect responsiveness during document indexing and retrieval.

---

## 🚀 Future Enhancements

Future versions of **DocuMind AI** will focus on improving scalability, responsiveness, and user experience by migrating the frontend to a modern web stack.

### Planned Improvements

- Replace the current **Streamlit frontend** with a **React.js + Node.js** web application to provide a smoother, single-page user experience without full-page reruns.
- Implement WebSocket-based real-time chat for faster responses.
- Add drag-and-drop document uploads with upload progress indicators.
- Improve deployment using Docker, Nginx, and cloud platforms such as Render, Railway, or Azure.
- Support OCR for scanned PDFs and image-based documents.
- Extend document support to DOCX, PPTX, HTML, and Markdown.
- Integrate LangGraph for agentic RAG workflows and self-verification.
- Replace ChromaDB with Qdrant or pgvector for larger-scale deployments.
- Add comprehensive RAG evaluation using Ragas and automated CI/CD with GitHub Actions.
## 📄 License + Acknowledgements

- **License**: MIT License
- **Developer**: Saptaparni Saha (B.Tech CSE - AI & Data Engineering, Lovely Professional University)
- **Segment**: Foundations of Applied Machine Learning (Summer Internship 2026)
- **Problem Statement Code**: I2 – Document Q&A (RAG over a Focused Corpus)
