# 🎯 Mock Interview Q&A: DocuMind-AI

These 5 technical Q&A pairs prepare you for questions an interviewer or 3rd-year internship evaluator will ask about your project.

---

### Q1: Why did you choose a Hybrid Retrieval approach (BM25 + Vector Search) instead of using pure dense vector search?
**Answer:**  
"Pure dense vector embeddings excel at capturing broad semantic concepts (e.g., matching 'car' with 'automobile'), but they struggle with exact keyword matching, technical acronyms (e.g., 'MLR', 'SLR', 'OLS'), table names, or specific error codes. Sparse retrieval using Rank-BM25 evaluates term frequency and inverse document frequency (TF-IDF), guaranteeing that exact keyword matches are scored high. By combining both using Reciprocal Rank Fusion ($RRF\ k=60$), DocuMind-AI gets the best of both worlds: deep semantic understanding from ChromaDB dense vectors and exact keyword precision from BM25."

---

### Q2: How does Reciprocal Rank Fusion (RRF) work, and why not just sum the Cosine Similarity and BM25 scores?
**Answer:**  
"Cosine similarity distance scores range strictly between -1 and +1 (or 0 to 1 for normalized vectors), whereas BM25 scores range from 0 to unbounded positive infinity depending on term rarity. Directly summing these raw scores would cause BM25 to completely dominate vector similarity. Reciprocal Rank Fusion ($RRF$) solves this by converting raw scores into ordinal rank positions ($r_m(d)$) and calculating:
$$RRF\_Score(d) = \sum \frac{1}{k + r_m(d)}$$
Using constant $k=60$ ensures that top-ranked results from both retrieval models receive high fused priority regardless of score scale differences."

---

### Q3: How do you handle LLM rate limits or quota exhaustion during user traffic spikes?
**Answer:**  
"DocuMind-AI implements an automated multi-tier LLM fallback cascade in `app/chatbot.py`. When a query request is dispatched, it attempts generation using `gemini-2.5-flash`. If an HTTP 429 (Too Many Requests / Quota Exceeded) status code is returned, the engine catches the exception and immediately cascades to `gemini-1.5-flash`. If external network connectivity fails entirely, the system activates an offline fallback mode that extracts relevant context snippets directly from local SQLite and ChromaDB storage."

---

### Q4: Why did you split text into 500-character chunks with a 50-character overlap?
**Answer:**  
"Choosing chunk size is a trade-off between semantic context preservation and retrieval precision. Chunks that are too large (e.g., 4000+ characters) dilute specific facts with irrelevant noise, making vector embeddings less distinct. Chunks that are too small (e.g., 100 characters) cut off sentences mid-thought. A 500-character window retains coherent paragraph context while fitting comfortably inside embedding model context limits. The 50-character overlap guarantees that key phrases appearing at chunk boundaries are not truncated."

---

### Q5: How do you ensure the LLM does not hallucinate answers or misattribute supplementary knowledge to the uploaded PDF?
**Answer:**  
"We combine three layers of grounding in `app/chatbot.py`: (1) `assess_context_depth()` inspects whether retrieved chunks are concise outlines (such as a syllabus) or detailed expositions and instructs the model not to claim unstated implementation details are documented in the source; (2) the prompt separates explicit document evidence (`[Citation X]`), reasonable inference, and supplementary general knowledge (`Additional explanation:`); and (3) `verify_claims_and_citations()` strips any `[Citation X]` tags inside supplementary sections and verifies claim-level term overlap against the cited chunk."

---

### Q6: How do Workspaces & Collections enforce strict RAG isolation without duplicating files or embeddings?
**Answer:**  
"In `app/database.py`, collections use a SQLite many-to-many join table (`collection_documents`) linking `collection_id` to `document_filename` (`ON DELETE CASCADE`) without duplicating files on disk or vectors in ChromaDB. When a user chats inside a collection (`collection_id`), `app/chatbot.py` resolves the allowed filenames via `get_collection_documents(collection_id)` and intersects any document filters with that set before hybrid retrieval runs—guaranteeing documents from other collections never enter the retrieval context."
