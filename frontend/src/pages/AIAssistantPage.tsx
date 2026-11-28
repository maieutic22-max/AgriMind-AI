/**
 * AIAssistantPage.tsx
 * Member 4 Core Deliverables:
 * - D27: Central Agentic AI Assistant
 * - D28: Agricultural RAG Knowledge System
 * - D29: Farmer Memory (Profile & Farm Context)
 */

import React, { useState } from 'react';
import { Bot, BookOpen, BrainCircuit, Landmark, Users } from 'lucide-react';
import { StatusBadge } from '../components/ui/StatusBadge';
import { ChatInterface } from '../modules/ai-assistant/ChatInterface';
import { RAGKnowledgePanel } from '../modules/ai-assistant/RAGKnowledgePanel';
import { FarmerMemoryPanel } from '../modules/ai-assistant/FarmerMemoryPanel';
import { GovernmentSchemesPanel } from '../modules/ai-assistant/GovernmentSchemesPanel';
import { ExpertConsultationPanel } from '../modules/ai-assistant/ExpertConsultationPanel';

export const AIAssistantPage: React.FC = () => {
  const [activeTab, setActiveTab] = useState<'assistant' | 'schemes' | 'experts' | 'rag' | 'memory'>('assistant');

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* ── Module header ── */}
      <div>
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-wider text-forest-700">
            AgriMind AI · Agricultural Intelligence
          </span>
          <StatusBadge status="connected" />
        </div>
        <h2 className="text-xl font-extrabold text-slate-900 tracking-tight">
          Farm Manager Assistant &amp; Agricultural Knowledge
        </h2>
        <p className="text-xs text-slate-500 mt-0.5">
          Ask questions about your crops, soil fertility, pest management, weather advisories, government subsidies, and expert consultation.
        </p>
      </div>

      {/* ── Navigation Tabs ── */}
      <div className="flex border-b border-slate-200 overflow-x-auto scrollbar-none">
        <button
          type="button"
          onClick={() => setActiveTab('assistant')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'assistant'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Bot className="w-4 h-4" />
          <span>Farm Assistant (Chat &amp; Voice)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('schemes')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'schemes'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Landmark className="w-4 h-4" />
          <span>Government Schemes &amp; Services</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('experts')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'experts'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <Users className="w-4 h-4" />
          <span>Expert Consultation</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('rag')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'rag'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BookOpen className="w-4 h-4" />
          <span>Agricultural Manuals (RAG)</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('memory')}
          className={`flex items-center gap-2 pb-3 px-4 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
            activeTab === 'memory'
              ? 'border-forest-800 text-forest-900'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <BrainCircuit className="w-4 h-4" />
          <span>Farmer Memory (Profile)</span>
        </button>
      </div>

      {/* ── Active View ── */}
      {activeTab === 'assistant' && <ChatInterface />}
      {activeTab === 'schemes' && <GovernmentSchemesPanel />}
      {activeTab === 'experts' && <ExpertConsultationPanel />}
      {activeTab === 'rag' && <RAGKnowledgePanel />}
      {activeTab === 'memory' && <FarmerMemoryPanel />}
    </div>
  );
};

