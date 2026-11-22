import pytest
import numpy as np
from pathlib import Path
from fastapi.testclient import TestClient

from app.main import app
from app.modules.rag.pdf_extractor import clean_text, chunk_text
from app.modules.rag.vector_store import FAISSVectorStore


@pytest.fixture
def client():
    return TestClient(app)


def test_pdf_extractor_clean_and_chunk():
    dirty_text = "This is  a test\r\n\r\n\r\nfor agronomic\t\x00practice in Maize. \nSowing rate is 20 kg/ha."
    cleaned = clean_text(dirty_text)
    assert "\x00" not in cleaned
    assert "for agronomic practice in Maize" in cleaned

    sample_doc = "ICAR-Maize-Manual.pdf"
    sample_text = (
        "Maize requires well-drained fertile loamy soil with pH between 6.5 and 7.5. "
        "The recommended seed rate for hybrid maize is 20 kg per hectare. "
        "Sow seeds at a depth of 3-5 cm with spacing of 60x20 cm. "
        "Apply nitrogen, phosphorus, and potassium in the ratio of 120:60:40 kg per hectare. "
        "Irrigate at critical stages: tasseling, silking, and grain filling to prevent moisture stress. "
    ) * 3

    chunks = chunk_text(sample_text, doc_name=sample_doc, page_number=5, chunk_size=300, chunk_overlap=50)
    assert len(chunks) >= 2
    for c in chunks:
        assert c["doc_name"] == sample_doc
        assert c["page_number"] == 5
        assert len(c["text"]) >= 40
        assert "chunk_id" in c


def test_faiss_vector_store_operations(tmp_path):
    store = FAISSVectorStore(index_dir=tmp_path, dimension=4)
    assert not store.is_indexed()
    assert store.total_chunks() == 0

    # Create dummy normalized vectors
    vecs = np.array([
        [1.0, 0.0, 0.0, 0.0],
        [0.0, 1.0, 0.0, 0.0],
        [0.7071, 0.7071, 0.0, 0.0]
    ], dtype=np.float32)

    meta = [
        {"chunk_id": "c1", "doc_name": "Doc1.pdf", "page_number": 1, "text": "Text 1"},
        {"chunk_id": "c2", "doc_name": "Doc2.pdf", "page_number": 2, "text": "Text 2"},
        {"chunk_id": "c3", "doc_name": "Doc3.pdf", "page_number": 3, "text": "Text 3"},
    ]

    store.build_and_save(vecs, meta, stats={"total_pdfs": 3})
    assert store.is_indexed()
    assert store.total_chunks() == 3

    # Query for [1.0, 0.0, 0.0, 0.0]
    q = np.array([[1.0, 0.0, 0.0, 0.0]], dtype=np.float32)
    results = store.search(q, top_k=2, score_threshold=0.5)
    assert len(results) == 2
    # First match should be Doc1.pdf with score ~1.0
    assert results[0][0]["doc_name"] == "Doc1.pdf"
    assert results[0][1] > 0.99
    # Second match should be Doc3.pdf with score ~0.7071
    assert results[1][0]["doc_name"] == "Doc3.pdf"
    assert 0.70 <= results[1][1] <= 0.72


def test_rag_status_endpoint(client):
    response = client.get("/api/v1/rag/status")
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert "is_indexed" in data
    assert "total_chunks" in data
    assert "embedding_model" in data
    assert data["embedding_model"] == "all-MiniLM-L6-v2"
