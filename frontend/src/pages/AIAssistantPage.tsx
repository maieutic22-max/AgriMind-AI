/**
 * AIAssistantPage.tsx
 * Member 4 Core Deliverables:
 * - D27: Central Agentic AI Assistant
 * - D28: Agricultural RAG Knowledge System
 */

import React, { useState } from 'react';
import { Bot, BookOpen } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ChatInterface } from '../modules/ai-assistant/ChatInterface';
import { RAGKnowledgePanel } from '../modules/ai-assistant/RAGKnowledgePanel';

export const AIAssistantPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'assistant' | 'rag'>('assistant');

  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {/* ── Module header ── */}
      <div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700">
            Module 4 · Member 4 Core Deliverables (D27 &amp; D28)
          </span>
          <StatusBadge status="connected" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Agentic AI Farm Manager &amp; Agricultural RAG Knowledge System
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Dual-engine agricultural intelligence: Multi-tool Agentic Assistant (D27) + PyMuPDF &amp; FAISS RAG System with Groq LLM Grounded Citations (D28).
        </p>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="flex border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'assistant'
            ? 'border-forest-800 text-forest-900'
            : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
        >
          <Bot className="w-4 h-4" />
          <span>Farm Manager Agent (Chat)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rag')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 transition-colors ${activeTab === 'rag'
            ? 'border-forest-800 text-forest-900'
            : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>ICAR Agricultural Knowledge (RAG)</span>
        </button>
      </div>

      {/* ── Active View ── */}
      {activeTab === 'assistant' ? <ChatInterface /> : <RAGKnowledgePanel />}
    </div>
  );
};
