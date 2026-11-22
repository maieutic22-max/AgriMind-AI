/**
 * ChatInterface.tsx
 * D27 – Central Agentic AI Assistant (Member 4)
 *
 * Full chat UI: message list, loading state, error banner, tool execution cards,
 * and input bar. Connects to POST /api/v1/assistant/chat via assistantApi.
 * Voice mic button is rendered but non-functional (reserved for D30).
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Bot, Send, Mic, Loader2, AlertCircle, RefreshCw, BookOpen } from 'lucide-react';
import { assistantApi } from './assistantApi';
import { ToolExecutionCard } from './ToolExecutionCard';
import type { ChatMessage, ToolExecution } from './types';

// ─── helpers ────────────────────────────────────────────────────────────────

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

const WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-0',
  role: 'assistant',
  content:
    'Good day! I am your AgriMind AI Farm Manager. ' +
    'I can query your farm records, check inventory, analyse plots, ' +
    'run crop simulations, and retrieve weather advisories. ' +
    'Ask me anything about your farm.',
  toolsExecuted: [],
  createdAt: nowIso(),
};

// ─── sub-components ──────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: ChatMessage;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({ message }) => {
  const isUser = message.role === 'user';
  const hasTools =
    !isUser &&
    Array.isArray(message.toolsExecuted) &&
    message.toolsExecuted.length > 0;

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
      {/* Bubble */}
      <div
        className={`max-w-[80%] p-3.5 rounded-2xl text-xs leading-relaxed whitespace-pre-wrap ${
          isUser
            ? 'bg-forest-800 text-white rounded-br-sm'
            : 'bg-slate-50 text-slate-800 border border-slate-200/80 rounded-bl-sm'
        }`}
      >
        {message.content}
      </div>

      {/* Tool execution cards (assistant only) */}
      {hasTools && (
        <div className="mt-2 w-full max-w-[80%] space-y-1.5">
          {(message.toolsExecuted as ToolExecution[]).map((tool, idx) => (
            <ToolExecutionCard key={`${message.id}-tool-${idx}`} tool={tool} />
          ))}
        </div>
      )}

      {/* Timestamp */}
      <span className="mt-1 text-[9px] text-slate-400">
        {new Date(message.createdAt).toLocaleTimeString([], {
          hour: '2-digit',
          minute: '2-digit',
        })}
      </span>
    </div>
  );
};

// ─── loading indicator ───────────────────────────────────────────────────────

const TypingIndicator: React.FC = () => (
  <div className="flex items-start">
    <div className="bg-slate-50 border border-slate-200/80 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2">
      <Loader2 className="w-3.5 h-3.5 text-forest-700 animate-spin" />
      <span className="text-xs text-slate-500">Farm Manager is thinking…</span>
    </div>
  </div>
);

// ─── main component ──────────────────────────────────────────────────────────

export const ChatInterface: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME_MESSAGE]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conversationId, setConversationId] = useState<string | undefined>(undefined);
  const [provider, setProvider] = useState<string>('—');

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Auto-scroll to latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = useCallback(
    async (e: React.FormEvent) => {
      e.preventDefault();
      const text = input.trim();
      if (!text || isLoading) return;

      setInput('');
      setError(null);

      // Append user bubble immediately
      const userMsg: ChatMessage = {
        id: makeId(),
        role: 'user',
        content: text,
        createdAt: nowIso(),
      };
      setMessages((prev) => [...prev, userMsg]);
      setIsLoading(true);

      try {
        const res = await assistantApi.sendMessage(text, conversationId);

        if (!res.success) {
          throw new Error(res.message || 'Assistant returned an error.');
        }

        const { data } = res;
        setConversationId(data.conversation_id);
        setProvider(data.provider);

        const assistantMsg: ChatMessage = {
          id: makeId(),
          role: 'assistant',
          content: data.reply,
          toolsExecuted: data.tools_executed ?? [],
          createdAt: data.created_at ?? nowIso(),
        };
        setMessages((prev) => [...prev, assistantMsg]);
      } catch (err: unknown) {
        const message =
          err instanceof Error ? err.message : 'Unknown error. Please try again.';
        setError(message);
      } finally {
        setIsLoading(false);
        // Refocus input
        setTimeout(() => inputRef.current?.focus(), 50);
      }
    },
    [input, isLoading, conversationId],
  );

  const handleReset = useCallback(async () => {
    if (!conversationId) {
      setMessages([{ ...WELCOME_MESSAGE, id: makeId(), createdAt: nowIso() }]);
      return;
    }
    try {
      await assistantApi.resetSession(conversationId);
    } catch {
      // Best-effort reset; clear client-side regardless
    }
    setConversationId(undefined);
    setProvider('—');
    setError(null);
    setMessages([{ ...WELCOME_MESSAGE, id: makeId(), createdAt: nowIso() }]);
  }, [conversationId]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      handleSend(e as unknown as React.FormEvent);
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm flex flex-col h-[520px]">
      {/* ── Header ── */}
      <div className="p-4 border-b border-slate-100 flex items-center justify-between flex-shrink-0">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-full bg-forest-800 text-white flex items-center justify-center">
            <Bot className="w-4 h-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-slate-900 flex items-center gap-1.5">
              Farm Manager Agent
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div className="text-[10px] text-slate-500">
              Agentic Tool-Calling · Provider:{' '}
              <span className="text-forest-700 font-medium">{provider}</span>
            </div>
          </div>
        </div>

        {/* Reset button */}
        <button
          type="button"
          onClick={handleReset}
          title="Start a new conversation"
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
        >
          <RefreshCw className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* ── Error banner ── */}
      {error && (
        <div className="mx-3 mt-2 flex-shrink-0 flex items-start gap-2 bg-red-50 border border-red-200 rounded-xl p-3 text-xs text-red-700">
          <AlertCircle className="w-3.5 h-3.5 mt-0.5 flex-shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Message stream ── */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4 min-h-0">
        {messages.map((m) => (
          <MessageBubble key={m.id} message={m} />
        ))}

        {isLoading && <TypingIndicator />}

        <div ref={bottomRef} />
      </div>

      {/* ── Grounding / citation footer (shown when last assistant msg has tools) ── */}
      {(() => {
        const last = [...messages].reverse().find((m) => m.role === 'assistant');
        const tools = last?.toolsExecuted ?? [];
        if (tools.length === 0) return null;
        const toolNames = tools.map((t) => t.tool).join(' · ');
        return (
          <div className="px-4 pb-2 flex-shrink-0 flex items-center gap-1 text-[10px] text-slate-400">
            <BookOpen className="w-3 h-3 text-emerald-600" />
            <span>Tools used: {toolNames}</span>
          </div>
        );
      })()}

      {/* ── Conversation ID footer ── */}
      {conversationId && (
        <div className="px-4 pb-1 flex-shrink-0 text-[9px] text-slate-300 font-mono truncate">
          Session: {conversationId}
        </div>
      )}

      {/* ── Input bar ── */}
      <form
        onSubmit={handleSend}
        className="p-3 border-t border-slate-100 flex items-center gap-2 flex-shrink-0"
      >
        {/* Mic – visual only; D30 will wire Web Speech API */}
        <button
          type="button"
          title="Voice input (coming in D30)"
          className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 transition-colors cursor-not-allowed"
          aria-label="Voice input – not yet available"
        >
          <Mic className="w-4 h-4" />
        </button>

        <input
          ref={inputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={isLoading}
          placeholder="Ask about crops, soil, weather, inventory, or machinery…"
          className="flex-1 p-2.5 text-xs border border-slate-200 rounded-xl focus:outline-none focus:ring-1 focus:ring-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed"
        />

        <button
          type="submit"
          disabled={isLoading || !input.trim()}
          className="p-2.5 bg-forest-800 hover:bg-forest-900 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-xl transition-colors shadow-sm"
          aria-label="Send message"
        >
          {isLoading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
        </button>
      </form>
    </div>
  );
};
