from langchain_text_splitters import RecursiveCharacterTextSplitter
import chromadb
import os
from pathlib import Path
from functools import lru_cache

PROJECT_ROOT = Path(__file__).resolve().parent.parent


class _EmbeddingResult:
    def __init__(self, data):
        self._data = data

    def tolist(self):
        return self._data


class _GeminiEmbeddingModel:
    """Lightweight cloud embedding client (zero PyTorch/RAM overhead on Render 512MB)."""

    def __init__(self, api_key: str):
        from google import genai
        self._client = genai.Client(api_key=api_key)

    def encode(self, texts, batch_size: int = 50, show_progress_bar: bool = False, task_type: str | None = None):
        import time
        from google.genai import types

        is_single = isinstance(texts, str)
        items = [texts] if is_single else list(texts)
        if not items:
            return _EmbeddingResult([])

        config = None
        if task_type:
            try:
                config = types.EmbedContentConfig(task_type=task_type)
            except Exception:
                config = None

        vectors = []
        step = min(batch_size, 50)
        for i in range(0, len(items), step):
            batch = items[i : i + step]
            last_err = None
            for attempt in range(3):
                try:
                    kwargs = {"model": "gemini-embedding-001", "contents": batch}
                    if config is not None:
                        kwargs["config"] = config
                    res = self._client.models.embed_content(**kwargs)
                    batch_vecs = [list(emb.values) for emb in res.embeddings]
                    if len(batch_vecs) != len(batch):
                        raise ValueError(f"Embedding count mismatch: expected {len(batch)}, got {len(batch_vecs)}")
                    vectors.extend(batch_vecs)
                    last_err = None
                    break
                except Exception as err:
                    last_err = err
                    msg = str(err).lower()
                    if attempt < 2 and any(k in msg for k in ("429", "503", "rate", "timeout", "unavailable", "resource_exhausted")):
                        time.sleep(0.8 * (2 ** attempt))
                        continue
                    raise
            if last_err is not None:
                raise last_err

        # Validate consistent vector dimensionality across all returned embeddings
        if vectors:
            expected_dim = len(vectors[0])
            if expected_dim == 0 or any(len(v) != expected_dim for v in vectors):
                raise ValueError(f"Inconsistent embedding vector dimensions detected (expected {expected_dim}).")

        return _EmbeddingResult(vectors[0] if is_single else vectors)


@lru_cache(maxsize=None)
def get_model():
    use_cloud = os.getenv("RENDER", "").lower() == "true" or os.getenv("USE_CLOUD_EMBEDDINGS", "").lower() in ("1", "true", "yes")
    api_key = os.getenv("GEMINI_API_KEY", "").strip()
    if use_cloud and api_key:
        return _GeminiEmbeddingModel(api_key)

    from sentence_transformers import SentenceTransformer
    try:
        return SentenceTransformer("all-MiniLM-L6-v2", local_files_only=True)
    except Exception:
        return SentenceTransformer("all-MiniLM-L6-v2")


@lru_cache(maxsize=256)
def embed_query_cached(query_text: str) -> tuple[float, ...]:
    """
    Bounded LRU cache (256 entries) for deterministic query embeddings.
    Eliminates duplicate embedding API/model calls on repeated or follow-up queries
    without caching LLM answers or risking cross-user leakage.
    """
    model = get_model()
    if isinstance(model, _GeminiEmbeddingModel):
        vec = model.encode(query_text, task_type="RETRIEVAL_QUERY").tolist()
    else:
        vec = model.encode(query_text).tolist()
    return tuple(float(x) for x in vec)

from app.storage import CHROMA_DIR


@lru_cache(maxsize=None)
def get_chroma_client():
    return chromadb.PersistentClient(path=str(CHROMA_DIR))

def get_chroma_collection():
    return get_chroma_client().get_or_create_collection("documind_ai")

class _CollectionProxy:
    def __getattr__(self, name):
        return getattr(get_chroma_collection(), name)

collection = _CollectionProxy()


import re

import re

def chunk_text(text, max_chunk_size=1000, overlap_size=150):
    """
    Semantic-aware text chunker using RecursiveCharacterTextSplitter.
    Preserves headings, paragraphs, bullet lists, markdown tables, and sentence boundaries.
    Returns a list of dictionaries with text and structural metadata.
    """
    if not text or not text.strip():
        return []

    lines = text.split("\n")
    blocks = []
    current_block = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            if current_block:
                blocks.append("\n".join(current_block))
                current_block = []
            continue

        # Check if line is a structural heading
        is_heading = False
        if len(stripped) < 120 and (
            re.match(r'^(?:#+|\d+(?:\.\d+)*\.?\s+|Chapter\s+\d+|Section\s+\d+|Unit\s+\d+|Part\s+\d+|Module\s+\d+)\b', stripped, re.IGNORECASE)
            or (stripped.isupper() and len(stripped.split()) <= 10)
        ):
            is_heading = True

        if is_heading:
            if current_block:
                blocks.append("\n".join(current_block))
                current_block = []
            blocks.append(stripped)
        else:
            current_block.append(line)

    if current_block:
        blocks.append("\n".join(current_block))

    full_text = "\n\n".join(blocks)

    splitter = RecursiveCharacterTextSplitter(
        chunk_size=max_chunk_size,
        chunk_overlap=overlap_size,
        separators=["\n\n", "\n", r"(?<=[.!?])\s+", " "],
        is_separator_regex=True
    )

    raw_chunks = splitter.split_text(full_text)
    if not raw_chunks:
        return []

    chunks = []
    search_offset = 0
    current_section = ""

    for idx, chunk_str in enumerate(raw_chunks, start=1):
        # Update active section heading if present
        lines_in_chunk = [l.strip() for l in chunk_str.split("\n") if l.strip()]
        for first_line in lines_in_chunk[:2]:
            if re.match(r'^(?:#+|\d+(?:\.\d+)*\.?\s+|Chapter\s+\d+|Section\s+\d+|Unit\s+\d+|Part\s+\d+|Module\s+\d+)\b', first_line, re.IGNORECASE) or (first_line.isupper() and len(first_line.split()) <= 10):
                current_section = first_line.lstrip("#").strip()
                break

        start_pos = full_text.find(chunk_str, search_offset)
        if start_pos == -1:
            start_pos = full_text.find(chunk_str)
        if start_pos != -1:
            end_pos = start_pos + len(chunk_str)
            search_offset = max(0, end_pos - overlap_size)
        else:
            start_pos = 0
            end_pos = len(chunk_str)

        chunks.append({
            "text": chunk_str,
            "chunk": idx,
            "start_char": start_pos,
            "end_char": end_pos,
            "section_heading": current_section
        })

    return chunks


def store_chunks(chunks, source_name, page_number=1, slide_number=None, document_id=None, extension=None):
    """
    Convert chunks into embeddings and store them in ChromaDB with complete page & offset metadata.
    """
    if not chunks:
        return

    # Normalize chunks (support both string list and dict list)
    chunk_texts = []
    chunk_metas = []

    for idx, c in enumerate(chunks, start=1):
        if isinstance(c, dict):
            text_str = c.get("text", "")
            chunk_idx = c.get("chunk", idx)
            start_char = c.get("start_char", 0)
            end_char = c.get("end_char", len(text_str))
            section_h = c.get("section_heading", "")
        else:
            text_str = str(c)
            chunk_idx = idx
            start_char = 0
            end_char = len(text_str)
            section_h = ""

        if text_str.strip():
            chunk_texts.append(text_str)
            chunk_metas.append({
                "chunk": chunk_idx,
                "start_char": start_char,
                "end_char": end_char,
                "section_heading": section_h,
            })

    if not chunk_texts:
        return

    # Batch encode all chunks in a single model call
    model = get_model()
    embeddings = model.encode(chunk_texts, batch_size=64, show_progress_bar=False).tolist()

    ext = extension or Path(source_name).suffix.lower()
    doc_id = str(document_id) if document_id else source_name
    slide_val = slide_number if slide_number is not None else 0
    page_val = page_number if page_number is not None else 1

    ids = [
        f"{source_name}_p{page_val}_s{slide_val}_chunk_{meta['chunk']}"
        for meta in chunk_metas
    ]

    metadatas = [
        {
            "source": source_name,
            "filename": source_name,
            "document": source_name,
            "document_id": doc_id,
            "page": page_val,
            "slide": slide_val,
            "chunk": meta["chunk"],
            "extension": ext,
            "start_char": meta["start_char"],
            "end_char": meta["end_char"],
            "section_heading": meta["section_heading"],
        }
        for meta in chunk_metas
    ]

    # Insert all chunks into ChromaDB in a single batch call
    collection.add(
        ids=ids,
        documents=chunk_texts,
        embeddings=embeddings,
        metadatas=metadatas,
    )

    print(f"Stored {len(chunk_texts)} chunks successfully for {source_name} (Page {page_val})!")


def store_chunks_batch(
    chunk_items,
    source_name,
    document_id=None,
    extension=None,
):
    """
    Encode and store all chunks for an entire document in a single batched model.encode()
    and ChromaDB collection.add() call for fast ingestion.
    """
    if not chunk_items:
        return

    texts = [item["text"] for item in chunk_items]
    model = get_model()
    if isinstance(model, _GeminiEmbeddingModel):
        embeddings = model.encode(texts, batch_size=64, show_progress_bar=False, task_type="RETRIEVAL_DOCUMENT").tolist()
    else:
        embeddings = model.encode(texts, batch_size=64, show_progress_bar=False).tolist()

    ext = extension or Path(source_name).suffix.lower()
    doc_id = str(document_id) if document_id else source_name

    ids = [
        f"{source_name}_p{item['page']}_s{item['slide']}_chunk_{item['chunk']}"
        for item in chunk_items
    ]
    metadatas = [
        {
            "source": source_name,
            "filename": source_name,
            "document": source_name,
            "document_id": doc_id,
            "page": item["page"],
            "slide": item["slide"],
            "chunk": item["chunk"],
            "extension": ext,
            "start_char": item["start_char"],
            "end_char": item["end_char"],
            "section_heading": item["section_heading"],
        }
        for item in chunk_items
    ]

    collection.add(
        ids=ids,
        documents=texts,
        embeddings=embeddings,
        metadatas=metadatas,
    )
    print(f"Stored {len(texts)} chunks successfully for {source_name} in 1 batch!")




def reset_collection():
    """
    Delete the entire ChromaDB collection using configured CHROMA_DIR.
    """
    try:
        c_client = chromadb.PersistentClient(path=str(CHROMA_DIR))
        c_client.delete_collection("documind_ai")
    except Exception:
        pass


def delete_document(document_name):
    """
    Delete every chunk belonging to one document.
    """

    results = collection.get(
        where={"document": document_name}
    )

    if results["ids"]:
        collection.delete(
            where={"document": document_name}
        )
        print(f"{document_name} removed from ChromaDB.")
    else:
        print(f"No embeddings found for {document_name}.")