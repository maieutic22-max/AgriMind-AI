/**
 * RAGKnowledgePanel.tsx
 * D28 – Agricultural RAG Knowledge System (Member 4)
 *
 * Dedicated RAG query & document citation interface.
 * Connects to POST /api/v1/rag/query and GET /api/v1/rag/status.
 * Displays grounded agronomic advisory synthesized by Groq LLM,
 * with exact document name and page number citations.
 */

import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  Search,
  FileText,
  ChevronDown,
  ChevronUp,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Database,
  Sparkles,
} from 'lucide-react';
import { ragApi } from './assistantApi';
import type { RAGCitation, RAGQueryResponse, RAGStatusResponse } from './types';

const SAMPLE_QUERIES = [
  'Maize seed rate, spacing and fertilizer dosage',
  'How to identify and control stem borer in Kharif crops?',
  'Chilli leaf curl and anthracnose pest management',
  'Soybean weed control and critical irrigation stages',
];

export const RAGKnowledgePanel: React.FC = () => {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<RAGStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [queryLoading, setQueryLoading] = useState(false);
  const [result, setResult] = useState<RAGQueryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedCitation, setExpandedCitation] = useState<string | null>(null);

  // Load index status on mount
  useEffect(() => {
    fetchStatus();
  }, []);

  const fetchStatus = async () => {
    setStatusLoading(true);
    try {
      const data = await ragApi.getStatus();
      setStatus(data);
    } catch {
      setStatus(null);
    } finally {
      setStatusLoading(false);
    }
  };

  const handleSearch = async (searchQuery: string) => {
    if (!searchQuery.trim() || queryLoading) return;
    setQuery(searchQuery);
    setQueryLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await ragApi.queryKnowledge(searchQuery, 4);
      setResult(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query agricultural knowledge base.';
      setError(msg);
    } finally {
      setQueryLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* ── Status Banner ── */}
      <div className="bg-slate-50 border border-slate-200/80 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-forest-800 text-white flex items-center justify-center">
            <Database className="w-4 h-4" />
          </div>
          <div>
            <div className="font-bold text-slate-800 flex items-center gap-2">
              Agricultural Knowledge Base
              {status?.is_indexed ? (
                <span className="inline-flex items-center gap-1 text-[10px] text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full font-semibold border border-emerald-200">
                  <CheckCircle2 className="w-3 h-3" /> FAISS Vector Store Active
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 text-[10px] text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full font-semibold border border-amber-200">
                  <AlertTriangle className="w-3 h-3" /> Index Building / Pending
                </span>
              )}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Embeddings: <span className="font-mono text-forest-700">all-MiniLM-L6-v2 (384d)</span> · LLM: <span className="font-mono text-forest-700">Groq llama-3.3-70b-versatile</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-4 text-[11px] text-slate-600">
          <div>
            <span className="text-slate-400">PDF Manuals: </span>
            <span className="font-bold text-slate-800">{statusLoading ? '...' : (status?.total_pdfs ?? 70)}</span>
          </div>
          <div>
            <span className="text-slate-400">Indexed Chunks: </span>
            <span className="font-bold text-slate-800">{statusLoading ? '...' : (status?.total_chunks ?? 0)}</span>
          </div>
        </div>
      </div>

      {/* ── Search Input ── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search package of practices, pest symptoms, fertilizer doses, weed control..."
              className="w-full pl-9 pr-3 py-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500"
            />
          </div>
          <button
            type="submit"
            disabled={queryLoading || !query.trim()}
            className="px-4 py-2.5 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50"
          >
            {queryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Consult Manuals</span>
          </button>
        </form>

        {/* Quick Sample Queries */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 font-medium">Quick suggestions:</span>
          {SAMPLE_QUERIES.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSearch(sample)}
              className="text-[10px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 px-2.5 py-1 rounded-lg transition-colors border border-slate-200/60"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* ── Error Banner ── */}
      {error && (
        <div className="bg-red-50 border border-red-200 text-red-700 rounded-xl p-3 text-xs flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── RAG Grounded Answer ── */}
      {result && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                ICAR &amp; Agronomy Evidence-Grounded Advisory
              </h3>
            </div>
            <div className="flex items-center gap-2 text-[10px] text-slate-400">
              <span>Model: <code className="font-mono text-forest-700">{result.model}</code></span>
              <span>·</span>
              <span>Confidence: <strong className="text-slate-700">{(result.confidence * 100).toFixed(1)}%</strong></span>
            </div>
          </div>

          {/* Answer text */}
          <div className="text-xs text-slate-800 leading-relaxed whitespace-pre-wrap bg-slate-50/50 p-4 rounded-xl border border-slate-100">
            {result.answer}
          </div>

          {/* Citations List */}
          {result.citations && result.citations.length > 0 && (
            <div className="space-y-2 pt-2">
              <h4 className="text-[11px] font-bold text-slate-700 flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-forest-700" />
                Verified Source Citations ({result.citations.length} retrieved passages)
              </h4>

              <div className="space-y-2">
                {result.citations.map((citation: RAGCitation, idx: number) => {
                  const isExpanded = expandedCitation === citation.chunk_id;
                  return (
                    <div
                      key={idx}
                      className="border border-slate-200/70 rounded-xl p-3 bg-white hover:border-slate-300 transition-colors"
                    >
                      <div
                        className="flex items-center justify-between cursor-pointer"
                        onClick={() =>
                          setExpandedCitation(isExpanded ? null : citation.chunk_id)
                        }
                      >
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-forest-50 text-forest-800 text-[10px] font-bold flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <div>
                            <span className="text-xs font-semibold text-slate-800">
                              {citation.doc_name}
                            </span>
                            <span className="ml-2 text-[10px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-medium">
                              Page {citation.page_number}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[10px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            Match: {(citation.similarity_score * 100).toFixed(1)}%
                          </span>
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                          )}
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-600 italic leading-relaxed bg-slate-50 p-2.5 rounded-lg">
                          &ldquo;{citation.chunk_text}&rdquo;
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
