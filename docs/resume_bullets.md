# 📄 Resume Bullets: DocuMind-AI Project

Use these polished resume bullets under your **Projects** section on your resume for 3rd-year internship and pre-placement applications:

---

### Option 1: AI / RAG Focused
- **Engineered an Adaptive Multi-Hop RAG Document Intelligence Platform (DocuMind-AI)** using **FastAPI**, **React 19 / TypeScript**, **PyMuPDF**, **ChromaDB**, **Rank-BM25**, and **Google Gemini API** ([Live on Vercel](https://docu-mind-ai-ruddy.vercel.app/)).
- **Implemented Hybrid Retrieval & Evidence-Boundary Grounding** combining **ChromaDB dense vectors** and **BM25** with **Reciprocal Rank Fusion (RRF k=60)**, MMR diversity, dynamic document-depth detection (`outline` vs. `detailed`), and claim-level citation verification.
- **Built Workspaces & Collections and 5-Mode Analyze & Compare** with SQLite many-to-many document scoping, SSE streaming, interactive PDF page/paragraph highlighting, and JWT / Google OAuth / Gmail SMTP OTP authentication.

---

### Option 2: Full-Stack / Software Engineering Focused
- **Architected a full-stack AI workspace (DocuMind-AI)** with a **React 19 + TypeScript + Tailwind v4** SPA deployed on **Vercel** and a **FastAPI** backend supporting SSE streaming, multi-format ingestion (PDF, DOCX, PPTX, TXT, MD), and SQLite persistence.
- **Engineered strict collection-scoped RAG isolation** via a SQLite many-to-many `collection_documents` schema, preserving Knowledge Library originals while scoping retrieval, insights, and chat history per workspace.
- **Built automated E2E & grounding regression suites** (`tests/test_collections_e2e.py`, `tests/test_grounding_regression.py`) covering syllabuses, research papers, technical manuals, business reports, and legal policies.
