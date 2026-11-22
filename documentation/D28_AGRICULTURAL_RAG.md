# AgriMind AI – Deliverable D28: Agricultural RAG Knowledge System

## Overview
Deliverable **D28 (Agricultural RAG)** provides an evidence-backed, grounded agricultural knowledge retrieval and question-answering system. It equips farmers and farm managers with verified Package of Practices, ICAR guidelines, crop protection advisories, and nutrient recommendations directly extracted from official Indian agricultural university and ICAR manuals.

---

## 1. System Architecture

```
[ Agriculture PDF Manuals (ragdoc/*.pdf) ]
                      │
                      ▼
[ PyMuPDF Document Extraction (app/modules/rag/pdf_extractor.py) ]
  • Recursive directory traversal
  • Page-level text extraction
  • Chunking (~500 chars, 100 overlap)
  • Metadata preservation: doc_name, page_number, chunk_id
                      │
                      ▼
[ Sentence Transformers Embeddings (app/modules/rag/embeddings.py) ]
  • Model: all-MiniLM-L6-v2 (384-dimensional dense vectors)
  • L2 Normalization (enables Cosine Similarity via Inner Product)
                      │
                      ▼
[ FAISS Vector Store Persistence (app/modules/rag/vector_store.py) ]
  • Index: faiss.IndexFlatIP(384)
  • Persisted files: index.faiss, chunks_metadata.json, info.json
  • Storage location: backend/data/rag_index/
                      │
                      ▼
[ Semantic Similarity Retrieval (app/modules/rag/rag_service.py) ]
  • Cosine score threshold filtering (default >= 0.25)
  • Top-K passage retrieval
                      │
                      ▼
[ Grounded Answer Generation (app/modules/rag/groq_service.py) ]
  • Model: Groq llama-3.3-70b-versatile
  • Strict agronomic grounding system prompt
  • Explicit document name & page number citations
  • Hallucination reduction and abstention handling
                      │
                      ▼
[ REST APIs & Frontend UI ]
  • FastAPI endpoints: /api/v1/rag/*
  • Central AI Assistant tool: query_agricultural_rag
  • React UI: RAGKnowledgePanel & AIAssistantPage tabs
```

---

## 2. API Endpoints

### 2.1 Get Index Status
- **Method:** `GET`
- **Route:** `/api/v1/rag/status`
- **Description:** Returns whether the index is loaded, number of indexed chunks, number of source PDFs, embedding model, and last ingestion timestamp.

### 2.2 Ingest Documents
- **Method:** `POST`
- **Route:** `/api/v1/rag/ingest`
- **Payload:**
  ```json
  {
    "docs_dir": null,
    "chunk_size": 500,
    "chunk_overlap": 100,
    "force_reindex": false
  }
  ```
- **Description:** Scans `ragdoc/`, extracts text with PyMuPDF, chunks, embeds, and writes the FAISS index to disk.

### 2.3 Grounded Knowledge Query
- **Method:** `POST`
- **Route:** `/api/v1/rag/query`
- **Payload:**
  ```json
  {
    "query": "How to control stem borer in maize?",
    "top_k": 4,
    "score_threshold": 0.25
  }
  ```
- **Response:**
  ```json
  {
    "success": true,
    "query": "How to control stem borer in maize?",
    "answer": "Grounded answer with citations...",
    "citations": [
      {
        "doc_name": "Maize.pdf",
        "page_number": 8,
        "chunk_id": "Maize.pdf_p8_c2_...",
        "chunk_text": "...",
        "similarity_score": 0.72
      }
    ],
    "model": "llama-3.3-70b-versatile",
    "confidence": 0.68,
    "is_abstained": false
  }
  ```

### 2.4 Semantic Chunk Retrieval
- **Method:** `POST`
- **Route:** `/api/v1/rag/retrieve`
- **Description:** Raw semantic search returning top-k matching chunks with similarity scores.

---

## 3. Tool Calling Integration with D27 Assistant
The RAG system is registered in `app/modules/ai_assistant/tools.py` as `query_agricultural_rag`. When a farmer asks pest, disease, fertilizer dosage, or crop practice questions in the Central AI Assistant chat, the assistant automatically invokes this tool and grounds its response with official ICAR manual citations.

---

## 4. Verification and Testing
Run pytest for the RAG module:
```powershell
cd AgriMind-AI\backend
& "C:\Users\HP\AppData\Local\Python\bin\python.exe" -m pytest tests/test_rag.py -v
```
All unit tests verify text extraction, chunking, FAISS index construction, similarity scoring, and API response structures.
