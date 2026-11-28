import React, { useState } from 'react';
import { BookOpen, ChevronDown, ChevronRight, FileText, AlertTriangle, ExternalLink } from 'lucide-react';
import type { RAGCitation } from './types';

interface FormattedMessageProps {
  content: string;
  citations?: RAGCitation[];
  isUser?: boolean;
}

/**
 * Parses inline markdown: **bold**, `code`, links [text](url), and bare URLs.
 */
function renderInline(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = [];
  // Regex matches **bold**, `code`, or markdown links [label](url)
  const regex = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)]+\)|https?:\/\/[^\s]+)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.substring(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      parts.push(
        <strong key={`b-${match.index}`} className="font-semibold text-slate-900">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      parts.push(
        <code key={`c-${match.index}`} className="px-1.5 py-0.5 rounded bg-slate-100 font-mono text-[11px] text-slate-800">
          {token.slice(1, -1)}
        </code>
      );
    } else if (token.startsWith('[') && token.includes('](')) {
      const linkMatch = token.match(/\[([^\]]+)\]\(([^)]+)\)/);
      if (linkMatch) {
        parts.push(
          <a
            key={`a-${match.index}`}
            href={linkMatch[2]}
            target="_blank"
            rel="noopener noreferrer"
            className="text-forest-700 hover:text-forest-900 underline inline-flex items-center gap-0.5 font-medium"
          >
            <span>{linkMatch[1]}</span>
            <ExternalLink className="w-2.5 h-2.5" />
          </a>
        );
      }
    } else if (token.startsWith('http')) {
      parts.push(
        <a
          key={`u-${match.index}`}
          href={token}
          target="_blank"
          rel="noopener noreferrer"
          className="text-forest-700 hover:text-forest-900 underline inline-flex items-center gap-0.5 font-medium"
        >
          <span>{token}</span>
          <ExternalLink className="w-2.5 h-2.5" />
        </a>
      );
    }
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.substring(lastIndex));
  }

  return parts;
}

export const FormattedMessage: React.FC<FormattedMessageProps> = ({ content, citations, isUser }) => {
  if (isUser) {
    return <span className="whitespace-pre-wrap">{content}</span>;
  }

  const lines = content.split('\n');
  const renderedElements: React.ReactNode[] = [];
  let currentList: string[] = [];
  let currentTable: string[][] = [];
  let isTable = false;
  let inCodeBlock = false;
  let codeBlockLines: string[] = [];
  let elementKey = 0;

  const flushList = () => {
    if (currentList.length > 0) {
      renderedElements.push(
        <ul key={`ul-${elementKey++}`} className="my-2 space-y-1 pl-1">
          {currentList.map((item, i) => (
            <li key={i} className="flex items-start gap-2 text-xs leading-relaxed text-slate-700">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 mt-1.5 shrink-0" />
              <span>{renderInline(item)}</span>
            </li>
          ))}
        </ul>
      );
      currentList = [];
    }
  };

  const flushTable = () => {
    if (currentTable.length > 0) {
      const headerRow = currentTable[0];
      const dataRows = currentTable.slice(1);
      renderedElements.push(
        <div key={`tbl-${elementKey++}`} className="my-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="min-w-full divide-y divide-slate-200 text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-800">
              <tr>
                {headerRow.map((cell, idx) => (
                  <th key={idx} className="px-3 py-2 text-left text-[11px] font-bold">
                    {renderInline(cell.trim())}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {dataRows.map((row, rIdx) => (
                <tr key={rIdx} className={rIdx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="px-3 py-1.5 text-slate-700 text-xs">
                      {renderInline(cell.trim())}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
      currentTable = [];
      isTable = false;
    }
  };

  const flushCode = () => {
    if (codeBlockLines.length > 0) {
      renderedElements.push(
        <pre key={`code-${elementKey++}`} className="my-2 p-3 bg-slate-900 text-slate-100 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed">
          <code>{codeBlockLines.join('\n')}</code>
        </pre>
      );
      codeBlockLines = [];
      inCodeBlock = false;
    }
  };

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    // Code blocks ```
    if (trimmed.startsWith('```')) {
      if (inCodeBlock) {
        flushCode();
      } else {
        flushList();
        flushTable();
        inCodeBlock = true;
      }
      continue;
    }
    if (inCodeBlock) {
      codeBlockLines.push(rawLine);
      continue;
    }

    // Markdown Table lines: | col1 | col2 |
    if (trimmed.startsWith('|') && trimmed.endsWith('|')) {
      // Check if it's separator line |---|---|
      if (trimmed.replace(/[|\-\s:]/g, '').length === 0) {
        continue;
      }
      flushList();
      const cells = trimmed
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim());
      currentTable.push(cells);
      isTable = true;
      continue;
    } else if (isTable) {
      flushTable();
    }

    if (!trimmed) {
      flushList();
      continue;
    }

    // Bullet points: •, -, *
    if (trimmed.startsWith('•') || trimmed.startsWith('- ') || trimmed.startsWith('* ')) {
      const itemText = trimmed.replace(/^([•\-\*]\s*)/, '');
      currentList.push(itemText);
      continue;
    }

    // Numbered items: 1. , 2.
    const numMatch = trimmed.match(/^(\d+)\.\s+(.*)/);
    if (numMatch) {
      flushList();
      renderedElements.push(
        <div key={`step-${elementKey++}`} className="flex items-start gap-2.5 my-1.5 pl-1">
          <span className="w-4 h-4 rounded-full bg-forest-100 text-forest-800 font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
            {numMatch[1]}
          </span>
          <div className="text-xs leading-relaxed text-slate-800">
            {renderInline(numMatch[2])}
          </div>
        </div>
      );
      continue;
    }

    flushList();

    // Section: Problem
    if (trimmed.includes('🌱') || trimmed.toLowerCase().startsWith('**problem') || trimmed.toLowerCase() === '**problem**') {
      renderedElements.push(
        <div key={`sec-${elementKey++}`} className="mt-3 mb-1.5 flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-50/80 px-2.5 py-1 rounded-lg border border-emerald-200/60 w-fit">
          <span>🌱</span>
          <span>{renderInline(trimmed.replace(/^[🌱\s\*#]+/, '').replace(/[\*:]+$/, ''))}</span>
        </div>
      );
      continue;
    }

    // Section: Possible Causes
    if (trimmed.includes('🔍') || trimmed.toLowerCase().includes('possible causes')) {
      renderedElements.push(
        <div key={`sec-${elementKey++}`} className="mt-3 mb-1.5 flex items-center gap-1.5 text-xs font-bold text-sky-800 bg-sky-50/80 px-2.5 py-1 rounded-lg border border-sky-200/60 w-fit">
          <span>🔍</span>
          <span>{renderInline(trimmed.replace(/^[🔍\s\*#]+/, '').replace(/[\*:]+$/, ''))}</span>
        </div>
      );
      continue;
    }

    // Section: What you should do
    if (trimmed.includes('✅') || trimmed.toLowerCase().includes('what you should do')) {
      renderedElements.push(
        <div key={`sec-${elementKey++}`} className="mt-3 mb-1.5 flex items-center gap-1.5 text-xs font-bold text-forest-800 bg-forest-50 px-2.5 py-1 rounded-lg border border-forest-200/60 w-fit">
          <span>✅</span>
          <span>{renderInline(trimmed.replace(/^[✅\s\*#]+/, '').replace(/[\*:]+$/, ''))}</span>
        </div>
      );
      continue;
    }

    // Section: Precautions
    if (trimmed.includes('⚠️') || trimmed.toLowerCase().includes('precautions')) {
      renderedElements.push(
        <div key={`sec-${elementKey++}`} className="mt-3 mb-1.5 flex items-center gap-1.5 text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-1 rounded-lg border border-amber-200/80 w-fit">
          <AlertTriangle className="w-3.5 h-3.5 text-amber-600" />
          <span>{renderInline(trimmed.replace(/^[⚠️\s\*#]+/, '').replace(/[\*:]+$/, ''))}</span>
        </div>
      );
      continue;
    }

    // Section: Sources
    if (trimmed.includes('📚') || trimmed.toLowerCase().startsWith('**sources') || trimmed.toLowerCase() === '**sources**') {
      renderedElements.push(
        <div key={`sec-${elementKey++}`} className="mt-3 mb-1 flex items-center gap-1.5 text-[11px] font-bold text-indigo-900">
          <BookOpen className="w-3.5 h-3.5 text-indigo-600" />
          <span>{renderInline(trimmed.replace(/^[📚\s\*#]+/, '').replace(/[\*:]+$/, ''))}</span>
        </div>
      );
      continue;
    }

    // Headers: ### or ## or #
    if (trimmed.startsWith('#')) {
      const headerText = trimmed.replace(/^#+\s*/, '');
      renderedElements.push(
        <h4 key={`h-${elementKey++}`} className="mt-3.5 mb-1 font-bold text-slate-900 text-xs flex items-center gap-1.5">
          <span className="w-1.5 h-3.5 bg-forest-700 rounded-sm" />
          {renderInline(headerText)}
        </h4>
      );
      continue;
    }

    // Standard paragraph
    renderedElements.push(
      <p key={`p-${elementKey++}`} className="my-1.5 text-xs leading-relaxed text-slate-800">
        {renderInline(trimmed)}
      </p>
    );
  }

  flushList();
  flushTable();
  flushCode();

  return (
    <div className="space-y-1">
      {renderedElements}

      {/* Expandable Citations Excerpt Drawer */}
      {citations && citations.length > 0 && (
        <CitationsAccordion citations={citations} />
      )}
    </div>
  );
};

export const CitationsAccordion: React.FC<{ citations: RAGCitation[] }> = ({ citations }) => {
  const [expanded, setExpanded] = useState(false);
  const [activeExcerpt, setActiveExcerpt] = useState<number | null>(null);

  if (!citations || citations.length === 0) return null;

  return (
    <div className="mt-3 pt-2.5 border-t border-slate-200/70">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex items-center gap-1.5 text-[11px] font-semibold text-forest-700 hover:text-forest-900 transition-colors select-none"
      >
        <BookOpen className="w-3 h-3 text-forest-600" />
        <span>Verified Agricultural Manuals ({citations.length} cited)</span>
        {expanded ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
      </button>

      {expanded && (
        <div className="mt-2 space-y-2">
          {citations.map((cit, idx) => (
            <div
              key={`cit-${idx}`}
              className="p-2.5 rounded-xl border border-slate-200 bg-white/95 text-[11px] shadow-2xs space-y-1.5"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <FileText className="w-3.5 h-3.5 text-forest-700 shrink-0" />
                  <span className="font-semibold text-slate-800 truncate" title={cit.doc_name}>
                    {cit.doc_name}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span className="px-1.5 py-0.5 rounded bg-forest-50 text-forest-800 font-medium text-[10px]">
                    Page {cit.page_number}
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-mono text-[9px]">
                    {Math.round(cit.similarity_score * 100)}% match
                  </span>
                </div>
              </div>

              {cit.chunk_text && (
                <div>
                  <button
                    onClick={() => setActiveExcerpt(activeExcerpt === idx ? null : idx)}
                    className="text-[10px] text-slate-500 hover:text-slate-700 underline underline-offset-2 flex items-center gap-1"
                  >
                    {activeExcerpt === idx ? 'Hide manual excerpt' : 'Read retrieved manual excerpt'}
                  </button>
                  {activeExcerpt === idx && (
                    <div className="mt-1 p-2 bg-slate-50 rounded-lg border border-slate-200/80 text-[10px] text-slate-700 leading-relaxed font-mono">
                      {cit.chunk_text}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
