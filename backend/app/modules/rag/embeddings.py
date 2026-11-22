import numpy as np
from typing import List, Union
from sentence_transformers import SentenceTransformer


class SentenceTransformerEmbedder:
    """
    Singleton wrapper around sentence-transformers 'all-MiniLM-L6-v2'.
    Generates normalized 384-dimensional vector embeddings for cosine similarity search.
    """
    _instance = None
    _model = None

    def __new__(cls, model_name: str = "all-MiniLM-L6-v2"):
        if cls._instance is None:
            cls._instance = super(SentenceTransformerEmbedder, cls).__new__(cls)
            cls._instance.model_name = model_name
        return cls._instance

    def _get_model(self) -> SentenceTransformer:
        if self._model is None:
            # Load model lazily
            self._model = SentenceTransformer(self.model_name)
        return self._model

    def embed_texts(self, texts: List[str], batch_size: int = 64) -> np.ndarray:
        """
        Embed a list of text strings into normalized numpy float32 vectors.
        Shape: (len(texts), 384)
        """
        if not texts:
            return np.empty((0, 384), dtype=np.float32)

        model = self._get_model()
        embeddings = model.encode(
            texts,
            batch_size=batch_size,
            show_progress_bar=False,
            convert_to_numpy=True,
            normalize_embeddings=True  # L2 normalization for cosine similarity with Inner Product
        )
        return embeddings.astype(np.float32)

    def embed_query(self, query: str) -> np.ndarray:
        """
        Embed a single query string into a normalized 2D numpy array of shape (1, 384).
        """
        model = self._get_model()
        embedding = model.encode(
            [query],
            show_progress_bar=False,
            convert_to_numpy=True,
            normalize_embeddings=True
        )
        return embedding.astype(np.float32)


# Export embedder singleton instance
embedder = SentenceTransformerEmbedder()
