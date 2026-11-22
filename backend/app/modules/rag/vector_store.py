import json
import os
from pathlib import Path
from typing import List, Dict, Any, Tuple, Optional
from datetime import datetime, timezone
import numpy as np
import faiss


class FAISSVectorStore:
    """
    FAISS-based persistent vector store using IndexFlatIP for normalized cosine similarity.
    Persists index vectors to index.faiss and associated text/page metadata to chunks_metadata.json.
    """

    def __init__(self, index_dir: Path, dimension: int = 384):
        self.index_dir = Path(index_dir)
        self.dimension = dimension
        self.index: Optional[faiss.Index] = None
        self.metadata: List[Dict[str, Any]] = []
        self.index_file = self.index_dir / "index.faiss"
        self.metadata_file = self.index_dir / "chunks_metadata.json"
        self.info_file = self.index_dir / "info.json"

        # Attempt to auto-load if index files already exist
        if self.index_file.exists() and self.metadata_file.exists():
            self.load()

    def is_indexed(self) -> bool:
        """Return True if index exists and contains vectors."""
        return self.index is not None and self.index.ntotal > 0 and len(self.metadata) > 0

    def total_chunks(self) -> int:
        return self.index.ntotal if self.index is not None else 0

    def build_and_save(
        self,
        embeddings: np.ndarray,
        chunks_metadata: List[Dict[str, Any]],
        stats: Optional[Dict[str, Any]] = None
    ) -> None:
        """
        Build a new FAISS IndexFlatIP from embeddings and persist to disk.
        """
        if len(embeddings) != len(chunks_metadata):
            raise ValueError(
                f"Count mismatch: {len(embeddings)} embeddings vs {len(chunks_metadata)} metadata items"
            )

        self.index_dir.mkdir(parents=True, exist_ok=True)

        # Create IndexFlatIP (Cosine similarity when vectors are L2-normalized)
        index = faiss.IndexFlatIP(self.dimension)
        if len(embeddings) > 0:
            index.add(embeddings)

        self.index = index
        self.metadata = chunks_metadata

        # Save FAISS binary index
        faiss.write_index(self.index, str(self.index_file))

        # Save metadata JSON
        with open(self.metadata_file, "w", encoding="utf-8") as f:
            json.dump(self.metadata, f, ensure_ascii=False, indent=2)

        # Save info JSON
        info = {
            "created_at": datetime.now(timezone.utc).isoformat(),
            "total_chunks": self.index.ntotal,
            "dimension": self.dimension,
            "metric": "IndexFlatIP (Cosine Similarity)",
            "embedding_model": "all-MiniLM-L6-v2",
            "stats": stats or {}
        }
        with open(self.info_file, "w", encoding="utf-8") as f:
            json.dump(info, f, ensure_ascii=False, indent=2)

    def load(self) -> bool:
        """
        Load index and metadata from disk.
        """
        if not self.index_file.exists() or not self.metadata_file.exists():
            return False

        try:
            self.index = faiss.read_index(str(self.index_file))
            with open(self.metadata_file, "r", encoding="utf-8") as f:
                self.metadata = json.load(f)
            return True
        except Exception as e:
            print(f"Error loading FAISS index: {e}")
            self.index = None
            self.metadata = []
            return False

    def search(
        self,
        query_vector: np.ndarray,
        top_k: int = 4,
        score_threshold: float = 0.25
    ) -> List[Tuple[Dict[str, Any], float]]:
        """
        Search for top_k most similar chunks.
        Returns list of (metadata_dict, similarity_score) tuples, filtered by score_threshold.
        """
        if not self.is_indexed() or self.index is None:
            return []

        if query_vector.ndim == 1:
            query_vector = query_vector.reshape(1, -1)

        k = min(top_k, self.index.ntotal)
        if k <= 0:
            return []

        scores, indices = self.index.search(query_vector, k)

        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx == -1 or idx >= len(self.metadata):
                continue
            sim_score = float(score)
            if sim_score >= score_threshold:
                results.append((self.metadata[idx], round(sim_score, 4)))

        return results

    def get_info(self) -> Dict[str, Any]:
        """Return index metadata info."""
        if self.info_file.exists():
            try:
                with open(self.info_file, "r", encoding="utf-8") as f:
                    return json.load(f)
            except Exception:
                pass

        return {
            "is_indexed": self.is_indexed(),
            "total_chunks": self.total_chunks(),
            "dimension": self.dimension,
            "index_path": str(self.index_dir)
        }
