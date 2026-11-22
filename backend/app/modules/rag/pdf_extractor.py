import os
import re
import uuid
from pathlib import Path
from typing import List, Dict, Any, Tuple
import pymupdf


def clean_text(text: str) -> str:
    """Normalize extracted text by removing control characters and collapsing whitespace."""
    if not text:
        return ""
    # Replace multiple spaces/newlines with a single space or standard newline
    text = re.sub(r'[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]', '', text)
    text = re.sub(r'\r\n|\r', '\n', text)
    text = re.sub(r'[ \t]+', ' ', text)
    text = re.sub(r'\n{3,}', '\n\n', text)
    return text.strip()


def chunk_text(
    text: str,
    doc_name: str,
    page_number: int,
    chunk_size: int = 500,
    chunk_overlap: int = 100
) -> List[Dict[str, Any]]:
    """
    Split text into overlapping chunks, preserving document name and page number.
    Uses sentence/paragraph boundaries where feasible.
    """
    cleaned = clean_text(text)
    if not cleaned or len(cleaned) < 40:
        return []

    chunks = []
    start = 0
    text_len = len(cleaned)

    chunk_idx = 0
    while start < text_len:
        end = min(start + chunk_size, text_len)
        
        # If not at the end of the text, try to break at a newline or period
        if end < text_len:
            break_point = -1
            # Look for sentence boundary (. \n) in the last 100 characters of the window
            search_window = cleaned[max(start, end - 100):end]
            for sep in ['\n\n', '.\n', '. ', '?\n', '? ', '!\n', '! ']:
                pos = search_window.rfind(sep)
                if pos != -1:
                    break_point = max(start, end - 100) + pos + len(sep)
                    break
            
            if break_point > start + 100:
                end = break_point

        chunk_snippet = cleaned[start:end].strip()
        if len(chunk_snippet) >= 40:
            chunk_idx += 1
            chunks.append({
                "chunk_id": f"{doc_name}_p{page_number}_c{chunk_idx}_{uuid.uuid4().hex[:6]}",
                "doc_name": doc_name,
                "page_number": page_number,
                "text": chunk_snippet,
                "char_count": len(chunk_snippet),
            })

        # Advance start by chunk_size - overlap
        step = max(end - start - chunk_overlap, 100)
        start += step

    return chunks


def extract_and_chunk_pdf(
    pdf_path: Path,
    chunk_size: int = 500,
    chunk_overlap: int = 100
) -> Tuple[List[Dict[str, Any]], int]:
    """
    Extract text from a single PDF using PyMuPDF and split into chunks.
    Returns (chunks, total_pages_processed).
    """
    chunks = []
    doc_name = pdf_path.name

    try:
        doc = pymupdf.open(str(pdf_path))
        page_count = len(doc)
        for page_idx in range(page_count):
            page_num = page_idx + 1  # 1-based page number
            try:
                page = doc[page_idx]
                page_text = page.get_text("text")
                page_chunks = chunk_text(
                    page_text,
                    doc_name=doc_name,
                    page_number=page_num,
                    chunk_size=chunk_size,
                    chunk_overlap=chunk_overlap
                )
                chunks.extend(page_chunks)
            except Exception as page_err:
                # Skip corrupted individual pages gracefully
                continue
        doc.close()
        return chunks, page_count
    except Exception as e:
        print(f"Warning: Failed to extract text from {pdf_path}: {e}")
        return [], 0


def extract_all_pdfs_from_directory(
    docs_dir: Path,
    chunk_size: int = 500,
    chunk_overlap: int = 100
) -> Tuple[List[Dict[str, Any]], Dict[str, Any]]:
    """
    Recursively extract and chunk all PDF files in the directory.
    Returns (all_chunks, summary_stats).
    """
    docs_dir = Path(docs_dir)
    if not docs_dir.exists():
        raise FileNotFoundError(f"Documentation directory not found: {docs_dir}")

    pdf_files = list(docs_dir.rglob("*.pdf"))
    all_chunks = []
    total_pages = 0
    processed_count = 0

    for pdf_file in pdf_files:
        file_chunks, pages = extract_and_chunk_pdf(
            pdf_file,
            chunk_size=chunk_size,
            chunk_overlap=chunk_overlap
        )
        if pages > 0:
            all_chunks.extend(file_chunks)
            total_pages += pages
            processed_count += 1

    stats = {
        "total_pdfs": len(pdf_files),
        "processed_pdfs": processed_count,
        "total_pages": total_pages,
        "total_chunks": len(all_chunks),
    }

    return all_chunks, stats
