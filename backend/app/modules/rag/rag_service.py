import os
import time
from pathlib import Path
from typing import List, Dict, Any, Optional, Tuple
from datetime import datetime, timezone

from app.core.config import settings
from app.modules.rag.pdf_extractor import extract_all_pdfs_from_directory
from app.modules.rag.embeddings import embedder
from app.modules.rag.vector_store import FAISSVectorStore
from app.modules.rag.groq_service import groq_rag_service


class AgriculturalRAGService:
    """
    Central orchestration service for Agricultural RAG (Deliverable D28).
    Connects PyMuPDF extraction, SentenceTransformer embeddings, FAISS indexing,
    and Groq LLM grounded synthesis.
    """

    def __init__(self, index_dir: Optional[Path] = None, docs_dir: Optional[Path] = None):
        self.index_dir = Path(index_dir or settings.RAG_INDEX_DIR)
        self.docs_dir = Path(docs_dir or settings.RAG_DOCS_DIR)
        self.vector_store = FAISSVectorStore(self.index_dir, dimension=384)

    def get_status(self) -> Dict[str, Any]:
        """Get index status and metadata."""
        info = self.vector_store.get_info()
        stats = info.get("stats", {})
        return {
            "is_indexed": self.vector_store.is_indexed(),
            "index_path": str(self.index_dir),
            "docs_dir": str(self.docs_dir),
            "total_chunks": self.vector_store.total_chunks(),
            "total_pdfs": stats.get("total_pdfs", 0),
            "embedding_model": "all-MiniLM-L6-v2",
            "last_ingested_at": info.get("created_at"),
        }

    def ingest_documents(
        self,
        docs_dir: Optional[str] = None,
        chunk_size: int = 500,
        chunk_overlap: int = 100,
        force_reindex: bool = False
    ) -> Dict[str, Any]:
        """
        Ingest all PDF documents from docs_dir, extract text, chunk, embed, and persist to FAISS.
        """
        target_dir = Path(docs_dir) if docs_dir else self.docs_dir
        if not target_dir.exists():
            raise FileNotFoundError(f"Target documents directory does not exist: {target_dir}")

        if self.vector_store.is_indexed() and not force_reindex:
            status = self.get_status()
            return {
                "success": True,
                "total_pdfs": status["total_pdfs"],
                "processed_pdfs": status["total_pdfs"],
                "total_pages": 0,
                "total_chunks": status["total_chunks"],
                "index_path": str(self.index_dir),
                "duration_seconds": 0.0,
                "message": "Index already exists and force_reindex is False. Reusing existing FAISS index."
            }

        start_time = time.time()
        print(f"Starting PDF extraction from {target_dir}...")
        chunks, stats = extract_all_pdfs_from_directory(
            target_dir,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap
        )

        if not chunks:
            return {
                "success": False,
                "total_pdfs": stats.get("total_pdfs", 0),
                "processed_pdfs": 0,
                "total_pages": stats.get("total_pages", 0),
                "total_chunks": 0,
                "index_path": str(self.index_dir),
                "duration_seconds": round(time.time() - start_time, 2),
                "message": "No extractable text chunks found in PDF files."
            }

        print(f"Extracted {len(chunks)} chunks across {stats['total_pages']} pages. Generating embeddings...")
        texts = [chunk["text"] for chunk in chunks]
        embeddings = embedder.embed_texts(texts, batch_size=128)

        print(f"Persisting FAISS vector index to {self.index_dir}...")
        self.vector_store.build_and_save(embeddings, chunks, stats=stats)
        duration = round(time.time() - start_time, 2)

        return {
            "success": True,
            "total_pdfs": stats["total_pdfs"],
            "processed_pdfs": stats["processed_pdfs"],
            "total_pages": stats["total_pages"],
            "total_chunks": len(chunks),
            "index_path": str(self.index_dir),
            "duration_seconds": duration,
            "message": f"Successfully ingested {stats['processed_pdfs']} PDFs into {len(chunks)} chunks in {duration}s."
        }

    def retrieve(
        self,
        query: str,
        top_k: int = 4,
        score_threshold: float = 0.25
    ) -> List[Tuple[Dict[str, Any], float]]:
        """
        Embed query and retrieve top matching chunks from FAISS vector store.
        """
        if not self.vector_store.is_indexed():
            return []

        query_vec = embedder.embed_query(query)
        results = self.vector_store.search(
            query_vec,
            top_k=top_k,
            score_threshold=score_threshold
        )
        return results

    def query_knowledge(
        self,
        query: str,
        top_k: int = 4,
        score_threshold: float = 0.25,
        language: str = "en"
    ) -> Dict[str, Any]:
        """
        Full RAG pipeline: Retrieve relevant PDF chunks -> Groq LLM grounded synthesis -> Citations.
        """
        retrieved_results = self.retrieve(
            query=query,
            top_k=top_k,
            score_threshold=score_threshold
        )

        llm_response = groq_rag_service.generate_grounded_answer(
            query=query,
            retrieved_chunks=retrieved_results,
            language=language
        )

        from app.modules.ai_assistant.assistant_service import clean_text_for_speech
        speech_text = clean_text_for_speech(llm_response["answer"])

        citations = []
        for chunk, score in retrieved_results:
            citations.append({
                "doc_name": chunk.get("doc_name", "Unknown"),
                "page_number": chunk.get("page_number", 1),
                "chunk_id": chunk.get("chunk_id", ""),
                "chunk_text": chunk.get("text", "")[:350],
                "similarity_score": score
            })

        return {
            "success": True,
            "query": query,
            "answer": llm_response["answer"],
            "speech_text": speech_text,
            "language": language,
            "citations": citations,
            "model": llm_response["model"],
            "confidence": llm_response["confidence"],
            "is_abstained": llm_response["is_abstained"],
            "retrieved_chunks_count": len(retrieved_results)
        }


# Export singleton service instance
rag_service = AgriculturalRAGService()
