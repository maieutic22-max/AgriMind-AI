from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class RAGCitation(BaseModel):
    doc_name: str = Field(..., description="Source PDF document name")
    page_number: int = Field(..., description="1-based page number in the source PDF")
    chunk_id: str = Field(..., description="Unique identifier for the chunk")
    chunk_text: str = Field(..., description="Snippet of retrieved text")
    similarity_score: float = Field(..., description="Cosine similarity score (0.0 - 1.0)")


class RAGQueryRequest(BaseModel):
    query: str = Field(..., min_length=2, description="Farmer query or agronomic question")
    top_k: int = Field(4, ge=1, le=10, description="Number of context chunks to retrieve")
    score_threshold: float = Field(0.25, ge=0.0, le=1.0, description="Minimum similarity threshold")
    language: Optional[str] = Field("en", description="Target response language: en, kn, hi, te, ta")
    input_mode: Optional[str] = Field("text", description="Input method: text or voice")


class RAGQueryResponse(BaseModel):
    success: bool = True
    query: str
    answer: str
    speech_text: Optional[str] = Field(None, description="Clean conversational speech text for TTS without markdown/brackets")
    language: str = Field("en", description="Response language")
    citations: List[RAGCitation] = []
    model: str
    confidence: float = Field(..., description="Confidence score based on retrieval relevance")
    is_abstained: bool = Field(False, description="True if no relevant content found and query was abstained")
    retrieved_chunks_count: int = 0


class RAGRetrieveRequest(BaseModel):
    query: str = Field(..., min_length=2)
    top_k: int = Field(5, ge=1, le=20)
    score_threshold: float = Field(0.2, ge=0.0, le=1.0)


class RAGRetrieveResponse(BaseModel):
    success: bool = True
    query: str
    total_retrieved: int
    chunks: List[RAGCitation]


class RAGIngestRequest(BaseModel):
    docs_dir: Optional[str] = Field(None, description="Path to folder containing agriculture PDFs")
    chunk_size: int = Field(500, ge=100, le=2000, description="Target character length per chunk")
    chunk_overlap: int = Field(100, ge=0, le=500, description="Character overlap between consecutive chunks")
    force_reindex: bool = Field(False, description="Force re-extraction and indexing even if index exists")


class RAGIngestResponse(BaseModel):
    success: bool
    total_pdfs: int
    processed_pdfs: int
    total_pages: int
    total_chunks: int
    index_path: str
    duration_seconds: float
    message: str


class RAGStatusResponse(BaseModel):
    success: bool = True
    is_indexed: bool
    index_path: str
    total_chunks: int
    total_pdfs: int
    embedding_model: str
    last_ingested_at: Optional[str] = None
    docs_dir: str
