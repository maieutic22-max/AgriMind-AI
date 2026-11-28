from fastapi import APIRouter, HTTPException, Query, status
from app.schemas.rag import (
    RAGStatusResponse,
    RAGIngestRequest,
    RAGIngestResponse,
    RAGQueryRequest,
    RAGQueryResponse,
    RAGRetrieveRequest,
    RAGRetrieveResponse,
    RAGCitation,
)
from app.modules.rag.rag_service import rag_service

router = APIRouter(prefix="/rag", tags=["Agricultural RAG"])


@router.get("/status", response_model=RAGStatusResponse)
async def get_rag_status():
    """
    Get current status of the Agricultural RAG FAISS index.
    """
    status_data = rag_service.get_status()
    return RAGStatusResponse(
        success=True,
        is_indexed=status_data["is_indexed"],
        index_path=status_data["index_path"],
        total_chunks=status_data["total_chunks"],
        total_pdfs=status_data["total_pdfs"],
        embedding_model=status_data["embedding_model"],
        last_ingested_at=status_data["last_ingested_at"],
        docs_dir=status_data["docs_dir"],
    )


@router.post("/ingest", response_model=RAGIngestResponse)
async def ingest_documents(payload: RAGIngestRequest):
    """
    Extract, chunk, embed, and index agricultural PDFs from ragdoc/ directory.
    """
    try:
        result = rag_service.ingest_documents(
            docs_dir=payload.docs_dir,
            chunk_size=payload.chunk_size,
            chunk_overlap=payload.chunk_overlap,
            force_reindex=payload.force_reindex,
        )
        return RAGIngestResponse(**result)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Failed to ingest agricultural documents: {str(e)}",
        )


@router.post("/query", response_model=RAGQueryResponse)
async def query_agricultural_knowledge(payload: RAGQueryRequest):
    """
    Query the agricultural knowledge base:
    1. Retrieve top-k relevant PDF chunks from FAISS vector store
    2. Generate grounded answer using Groq LLM
    3. Return answer with precise citations (document name, page number)
    """
    if not rag_service.vector_store.is_indexed():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="FAISS index is not built yet. Please trigger POST /api/v1/rag/ingest first.",
        )

    try:
        response_data = rag_service.query_knowledge(
            query=payload.query,
            top_k=payload.top_k,
            score_threshold=payload.score_threshold,
            language=payload.language or "en"
        )
        return RAGQueryResponse(**response_data)
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error querying agricultural knowledge base: {str(e)}",
        )


@router.post("/retrieve", response_model=RAGRetrieveResponse)
async def retrieve_relevant_chunks(payload: RAGRetrieveRequest):
    """
    Semantic similarity retrieval endpoint returning raw matched chunks and similarity scores.
    """
    if not rag_service.vector_store.is_indexed():
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="FAISS index is not built yet. Please trigger POST /api/v1/rag/ingest first.",
        )

    try:
        results = rag_service.retrieve(
            query=payload.query,
            top_k=payload.top_k,
            score_threshold=payload.score_threshold,
        )
        citations = [
            RAGCitation(
                doc_name=chunk.get("doc_name", "Unknown"),
                page_number=chunk.get("page_number", 1),
                chunk_id=chunk.get("chunk_id", ""),
                chunk_text=chunk.get("text", "")[:400],
                similarity_score=score,
            )
            for chunk, score in results
        ]
        return RAGRetrieveResponse(
            success=True,
            query=payload.query,
            total_retrieved=len(citations),
            chunks=citations,
        )
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error retrieving chunks: {str(e)}",
        )
