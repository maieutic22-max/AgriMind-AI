/**
 * ChatInterface.tsx
 * D27, D28, D29 & D30 – AgriMind AI Central Agricultural & Voice Assistant
 *
 * ChatGPT-style conversational & multilingual voice experience:
 * - Collapsible sidebar with persistent conversation history
 * - Automatic title generation, rename, and delete
 * - Multilingual Voice Input (STT) with Kannada, Hindi, Telugu, Tamil, English
 * - Conversational Text-to-Speech (TTS) with play/pause/replay and speech cleanup
 * - Optional continuous conversational loop
 * - Empty state with agricultural suggestions in chosen language
 * - Follow-up conversation context preservation
 * - Structured markdown rendering with citations
 */

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  Send,
  Loader2,
  AlertCircle,
  PanelLeft,
  Plus,
  Sparkles,
  Wrench,
  ChevronDown,
  ChevronRight,
  RotateCcw,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Play,
  Pause,
  Languages,
  Square,
  Radio,
  X,
} from 'lucide-react';
import { assistantApi } from './assistantApi';
import { ToolExecutionCard } from './ToolExecutionCard';
import { FormattedMessage } from './FormattedMessage';
import { ChatSidebar } from './ChatSidebar';
import { SUPPORTED_VOICE_LANGUAGES, getLanguageConfig } from './languages';
import { useVoiceAssistant } from './useVoiceAssistant';
import type { ChatMessage, ToolExecution, RAGCitation, ConversationSummary } from './types';

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

const SUGGESTIONS_BY_LANG: Record<string, Array<{ icon: string; title: string; prompt: string }>> = {
  en: [
    {
      icon: '🍅',
      title: 'Tomato Yellow Leaves',
      prompt: 'My tomato leaves are turning yellow with green veins. What should I do?',
    },
    {
      icon: '🏛️',
      title: 'Government Schemes & Subsidy',
      prompt: 'Am I eligible for PM-KISAN or PMKSY micro irrigation subsidy? How can I apply?',
    },
    {
      icon: '👨‍🔬',
      title: 'Consult Agricultural Expert',
      prompt: 'Which agricultural specialist can help diagnose my crop disease, and what slots are available?',
    },
    {
      icon: '🌽',
      title: 'Maize Fertilizer Schedule',
      prompt: 'Which fertilizer schedule and NPK dosage should I use for hybrid maize?',
    },
    {
      icon: '🌧️',
      title: 'Weather & Spray Advisory',
      prompt: 'What is today’s weather forecast and spraying advisory for my farm?',
    },
  ],
  kn: [
    {
      icon: '🍅',
      title: 'ಟೊಮೇಟೊ ಎಲೆ ಹಳದಿ',
      prompt: 'ನನ್ನ ಜಮೀನಿನಲ್ಲಿ ಟೊಮೇಟೊ ಎಲೆಗಳು ಹಳದಿಯಾಗುತ್ತಿವೆ. ಯಾವ ಗೊಬ್ಬರ ಅಥವಾ ಔಷಧ ಬಳಸಬೇಕು?',
    },
    {
      icon: '🏛️',
      title: 'ಸರ್ಕಾರಿ ಯೋಜನೆಗಳು & ಸಹಾಯಧನ',
      prompt: 'ಪಿಎಂ-ಕಿಸಾನ್ ಅಥವಾ ಹನಿ ನೀರಾವರಿ ಸಹಾಯಧನಕ್ಕೆ ನಾನು ಅರ್ಹನೇ? ಅರ್ಜಿ ಸಲ್ಲಿಸುವುದು ಹೇಗೆ?',
    },
    {
      icon: '👨‍🔬',
      title: 'ಕೃಷಿ ತಜ್ಞರ ಸಲಹೆ',
      prompt: 'ನನ್ನ ಬೆಳೆ ರೋಗ ಪರೀಕ್ಷಿಸಲು ಯಾವ ಕೃಷಿ ವಿಜ್ಞಾನಿ ಲಭ್ಯವಿದ್ದಾರೆ ಮತ್ತು ಸಮಯ ನಿಗದಿಪಡಿಸುವುದು ಹೇಗೆ?',
    },
    {
      icon: '🌽',
      title: 'ಮೆಕ್ಕೆಜೋಳಕ್ಕೆ ಗೊಬ್ಬರ',
      prompt: 'ಮೆಕ್ಕೆಜೋಳ ಬೆಳೆಗೆ ಯೂರಿಯಾ ಮತ್ತು ಡಿಎಪಿ ಗೊಬ್ಬರವನ್ನು ಯಾವಾಗ ಮತ್ತು ಎಷ್ಟು ಹಾಕಬೇಕು?',
    },
  ],
  hi: [
    {
      icon: '🍅',
      title: 'टमाटर की पत्तियां पीली',
      prompt: 'टमाटर के पत्ते पीले पड़ रहे हैं, इसके नियंत्रण के लिए क्या उपाय करें?',
    },
    {
      icon: '🏛️',
      title: 'सरकारी योजनाएं और सब्सिडी',
      prompt: 'क्या मैं पीएम-किसान या ड्रिप सिंचाई सब्सिडी के लिए पात्र हूं? आवेदन कैसे करें?',
    },
    {
      icon: '👨‍🔬',
      title: 'कृषि विशेषज्ञ से परामर्श',
      prompt: 'फसल रोग के लिए कौन से कृषि वैज्ञानिक उपलब्ध हैं और परामर्श कैसे बुक करें?',
    },
    {
      icon: '🌽',
      title: 'मक्का में खाद प्रबंधन',
      prompt: 'मक्का की फसल में यूरिया और एनपीके खाद की सही मात्रा और समय क्या है?',
    },
  ],
  te: [
    {
      icon: '🍅',
      title: 'టమోటా ఆకుల పసుపు',
      prompt: 'టమోటా ఆకులు పసుపు రంగులోకి మారుతున్నాయి. నేను ఏ మందు వాడాలి?',
    },
    {
      icon: '🏛️',
      title: 'ప్రభుత్వ పథకాలు & రాయితీ',
      prompt: 'నేను పీఎం-కిసాన్ లేదా బిందు సేద్యం రాయితీకి అర్హుడనా? దరఖాస్తు ఎలా చేయాలి?',
    },
    {
      icon: '👨‍🔬',
      title: 'వ్యవసాయ నిపుణుల సలహా',
      prompt: 'పంట వ్యాధి నిర్ధారణకు ఏ నిపుణులు అందుబాటులో ఉన్నారు మరియు స్లాట్ ఎలా బుక్ చేయాలి?',
    },
    {
      icon: '🌽',
      title: 'మొక్కజొన్న ఎరువులు',
      prompt: 'మొక్కజొన్న పంటకు ఎరువులు ఎప్పుడు, ఎంత మోతాదులో వేయాలి?',
    },
  ],
  ta: [
    {
      icon: '🍅',
      title: 'தக்காளி இலை மஞ்சள்',
      prompt: 'தக்காளி பயிரில் இலைகள் மஞ்சள் நிறமாக மாறுகின்றன. என்ன உரம் இட வேண்டும்?',
    },
    {
      icon: '🏛️',
      title: 'அரசு திட்டங்கள் & மானியம்',
      prompt: 'பிஎம்-கிசான் அல்லது சொட்டு நீர் பாசன மானியத்திற்கு நான் தகுதியானவரா? விண்ணப்பிப்பது எப்படி?',
    },
    {
      icon: '👨‍🔬',
      title: 'விவசாய நிபுணர் ஆலோசனை',
      prompt: 'பயிர் நோயைக் கண்டறிய எந்த விவசாய நிபுணரை அணுகலாம் மற்றும் முன்பதிவு செய்வது எப்படி?',
    },
    {
      icon: '🌽',
      title: 'மக்காச்சோள உரம்',
      prompt: 'மக்காச்சோளப் பயிருக்கு உர அட்டவணை மற்றும் பரிந்துரைக்கப்பட்ட அளவு என்ன?',
    },
  ],
};

// ─── Message Bubble ──────────────────────────────────────────────────────────

interface MessageBubbleProps {
  message: ChatMessage;
  onSpeak?: (text: string) => void;
  isCurrentlySpeaking?: boolean;
  onStopSpeech?: () => void;
}

const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  onSpeak,
  isCurrentlySpeaking,
  onStopSpeech,
}) => {
  const isUser = message.role === 'user';
  const hasTools =
    !isUser &&
    Array.isArray(message.toolsExecuted) &&
    message.toolsExecuted.length > 0;

  const [showTechnical, setShowTechnical] = useState(false);

  // Extract citations from message or from tools executed
  const citations: RAGCitation[] = message.citations ? [...message.citations] : [];
  if (hasTools && citations.length === 0) {
    for (const t of message.toolsExecuted as ToolExecution[]) {
      if (t.tool === 'query_agricultural_rag' && t.result?.citations && Array.isArray(t.result.citations)) {
        citations.push(...t.result.citations);
      }
    }
  }

  const speechPayload = message.speechText || message.content;

  return (
    <div className={`flex flex-col ${isUser ? 'items-end' : 'items-start'} my-1`}>
      {/* Sender indicator for assistant */}
      {!isUser && (
        <div className="flex items-center justify-between w-full max-w-[90%] sm:max-w-[85%] px-1 mb-1">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-forest-800">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span>AgriMind AI Assistant</span>
          </div>

          {/* Voice Playback Button for Assistant Message */}
          {onSpeak && (
            <button
              onClick={() => {
                if (isCurrentlySpeaking && onStopSpeech) {
                  onStopSpeech();
                } else {
                  onSpeak(speechPayload);
                }
              }}
              className={`flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full font-medium transition-colors ${
                isCurrentlySpeaking
                  ? 'bg-amber-100 text-amber-800 hover:bg-amber-200'
                  : 'bg-slate-100 text-slate-600 hover:bg-forest-100 hover:text-forest-800'
              }`}
              title={isCurrentlySpeaking ? 'Stop voice playback' : 'Listen to voice response'}
            >
              {isCurrentlySpeaking ? (
                <>
                  <Square className="w-2.5 h-2.5 fill-current" />
                  <span>Stop</span>
                </>
              ) : (
                <>
                  <Volume2 className="w-3 h-3" />
                  <span>Listen</span>
                </>
              )}
            </button>
          )}
        </div>
      )}

      {/* Bubble */}
      <div
        className={`max-w-[90%] sm:max-w-[85%] p-4 rounded-2xl text-xs leading-relaxed ${
          isUser
            ? 'bg-forest-800 text-white rounded-br-sm shadow-xs'
            : 'bg-white text-slate-800 border border-slate-200/90 rounded-bl-sm shadow-xs'
        }`}
      >
        <FormattedMessage
          content={message.content}
          citations={citations.length > 0 ? citations : undefined}
          isUser={isUser}
        />
      </div>

      {/* Collapsed Technical Tool Execution (Developer / Audit Drawer) */}
      {hasTools && (
        <div className="mt-1.5 w-full max-w-[90%] sm:max-w-[85%]">
          <button
            onClick={() => setShowTechnical(!showTechnical)}
            className="flex items-center gap-1.5 text-[10px] text-slate-400 hover:text-slate-600 font-medium px-2 py-0.5 rounded transition-colors select-none"
          >
            <Wrench className="w-3 h-3 text-slate-400" />
            <span>
              {showTechnical
                ? 'Hide Technical Details'
                : `Technical execution (${(message.toolsExecuted as ToolExecution[]).length} tool${(message.toolsExecuted as ToolExecution[]).length > 1 ? 's' : ''})`}
            </span>
            {showTechnical ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
          </button>

          {showTechnical && (
            <div className="mt-1.5 space-y-1.5 pl-1">
              {(message.toolsExecuted as ToolExecution[]).map((tool, idx) => (
                <ToolExecutionCard key={`${message.id}-tool-${idx}`} tool={tool} />
              ))}
            </div>
          )}
        </div>
      )}

      {/* Timestamp & Input Mode badge */}
      <div className="mt-1 px-1 flex items-center gap-1.5 text-[9px] text-slate-400">
        {message.inputMode === 'voice' && (
          <span className="flex items-center gap-0.5 px-1 py-0.2 bg-slate-100 rounded text-slate-500 font-medium">
            <Mic className="w-2.5 h-2.5" />
            Voice
          </span>
        )}
        <span>
          {message.createdAt
            ? new Date(message.createdAt).toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })
            : ''}
        </span>
      </div>
    </div>
  );
};

// ─── Loading Indicator ───────────────────────────────────────────────────────

const TypingIndicator: React.FC = () => (
  <div className="flex items-start my-1">
    <div className="bg-white border border-slate-200/80 rounded-2xl rounded-bl-sm px-4 py-3 flex items-center gap-2 shadow-2xs">
      <Loader2 className="w-3.5 h-3.5 text-forest-700 animate-spin" />
      <span className="text-xs text-slate-500 font-medium">AgriMind AI is consulting agronomic manuals…</span>
    </div>
  </div>
);

// ─── Main Chat Interface Component ──────────────────────────────────────────

export const ChatInterface: React.FC = () => {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [activeTitle, setActiveTitle] = useState<string>('New Conversation');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedPrompt, setLastFailedPrompt] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  // D30 Voice Assistant State
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => {
    return localStorage.getItem('agrimind_voice_language') || 'en';
  });
  const [continuousVoiceMode, setContinuousVoiceMode] = useState<boolean>(false);
  const [autoPlayAudio, setAutoPlayAudio] = useState<boolean>(true);

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  // Hook for STT and TTS
  const {
    isListening,
    transcript,
    interimTranscript,
    recordingSeconds,
    isSpeaking,
    isPaused,
    activeSpeechText,
    voiceError,
    setVoiceError,
    startListening,
    stopListening,
    cancelListening,
    speakText,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
  } = useVoiceAssistant({
    languageCode: selectedLanguage,
    onTranscriptionComplete: (finalText) => {
      // Put finalized spoken text into the input field so farmer can inspect or edit
      setInput((prev) => (prev ? `${prev} ${finalText}` : finalText));
      if (continuousVoiceMode) {
        // In continuous mode, trigger automatic dispatch
        setTimeout(() => {
          handleSend(finalText, 'voice');
        }, 300);
      }
    },
    onSpeechEnd: () => {
      // If continuous mode is on, open mic for follow-up question
      if (continuousVoiceMode) {
        setTimeout(() => {
          startListening();
        }, 500);
      }
    },
  });

  // Keep input updated with live interim speech while talking
  useEffect(() => {
    if (transcript || interimTranscript) {
      const combined = `${transcript} ${interimTranscript}`.trim();
      if (combined) {
        setInput(combined);
      }
    }
  }, [transcript, interimTranscript]);

  const handleLanguageChange = (langCode: string) => {
    setSelectedLanguage(langCode);
    localStorage.setItem('agrimind_voice_language', langCode);
    stopSpeech();
    cancelListening();
  };

  // Auto-scroll to bottom
  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    bottomRef.current?.scrollIntoView({ behavior });
  }, []);

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading, scrollToBottom]);

  // Load conversations on mount
  useEffect(() => {
    loadConversations();
  }, []);

  const loadConversations = async () => {
    try {
      const data = await assistantApi.listConversations();
      setConversations(data.conversations || []);

      const storedId = localStorage.getItem('agrimind_active_conversation_id');
      if (storedId && data.conversations.some((c) => c.id === storedId)) {
        selectConversation(storedId);
      } else if (data.conversations.length > 0) {
        selectConversation(data.conversations[0].id);
      } else {
        startNewChat();
      }
    } catch (err) {
      console.error('Failed to load conversations:', err);
    }
  };

  const selectConversation = async (conversationId: string) => {
    stopSpeech();
    cancelListening();
    setActiveConversationId(conversationId);
    localStorage.setItem('agrimind_active_conversation_id', conversationId);
    setError(null);
    setLastFailedPrompt(null);

    try {
      const data = await assistantApi.getConversation(conversationId);
      setActiveTitle(data.title || 'Conversation');

      const loadedMessages: ChatMessage[] = (data.messages || []).map((m) => ({
        id: m.id,
        role: m.role,
        content: m.content,
        toolsExecuted: m.tools_executed,
        citations: m.citations,
        createdAt: m.created_at,
      }));

      setMessages(loadedMessages);
    } catch (err) {
      console.error(`Failed to load history for ${conversationId}:`, err);
      setMessages([]);
    }
  };

  const startNewChat = () => {
    stopSpeech();
    cancelListening();
    setActiveConversationId(null);
    localStorage.removeItem('agrimind_active_conversation_id');
    setActiveTitle('New Conversation');
    setMessages([]);
    setError(null);
    setLastFailedPrompt(null);
    if (inputRef.current) {
      inputRef.current.focus();
    }
  };

  const handleRenameConversation = async (id: string, newTitle: string) => {
    try {
      await assistantApi.renameConversation(id, newTitle);
      if (activeConversationId === id) {
        setActiveTitle(newTitle);
      }
      setConversations((prev) =>
        prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c))
      );
    } catch (err) {
      console.error('Failed to rename conversation:', err);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    try {
      await assistantApi.deleteConversation(id);
      setConversations((prev) => prev.filter((c) => c.id !== id));
      if (activeConversationId === id) {
        startNewChat();
      }
    } catch (err) {
      console.error('Failed to delete conversation:', err);
    }
  };

  const handleSend = async (textToSend?: string, inputMethod: 'text' | 'voice' = 'text') => {
    const trimmed = (textToSend !== undefined ? textToSend : input).trim();
    if (!trimmed || loading) return;

    // Stop microphone if still listening
    if (isListening) {
      stopListening();
    }
    // Stop any ongoing speech playback
    stopSpeech();

    setInput('');
    setError(null);
    setLastFailedPrompt(null);

    const userMsg: ChatMessage = {
      id: makeId(),
      role: 'user',
      content: trimmed,
      inputMode: inputMethod,
      toolsExecuted: [],
      createdAt: nowIso(),
    };

    setMessages((prev) => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await assistantApi.sendMessage(
        trimmed,
        activeConversationId || undefined,
        undefined,
        selectedLanguage,
        inputMethod
      );
      const data = res.data;

      // Update active conversation ID if newly created
      if (!activeConversationId && data.conversation_id) {
        setActiveConversationId(data.conversation_id);
        localStorage.setItem('agrimind_active_conversation_id', data.conversation_id);
        loadConversations();
      }

      const asstMsg: ChatMessage = {
        id: makeId(),
        role: 'assistant',
        content: data.reply,
        speechText: data.speech_text,
        language: data.language || selectedLanguage,
        inputMode: (data.input_mode as 'text' | 'voice') || inputMethod,
        toolsExecuted: data.tools_executed,
        citations: data.citations,
        createdAt: data.created_at || nowIso(),
      };

      setMessages((prev) => [...prev, asstMsg]);

      // Auto-play voice answer if enabled or if user queried via voice
      if (autoPlayAudio || inputMethod === 'voice' || continuousVoiceMode) {
        const textToRead = data.speech_text || data.reply;
        speakText(textToRead);
      }

      // Update local timestamp on conversations list
      if (data.conversation_id) {
        setConversations((prev) =>
          prev.map((c) =>
            c.id === data.conversation_id
              ? { ...c, updated_at: nowIso(), message_count: c.message_count + 2 }
              : c
          )
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error communicating with AgriMind AI.';
      setError(msg);
      setLastFailedPrompt(trimmed);
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  const currentLangConfig = getLanguageConfig(selectedLanguage);
  const suggestions = SUGGESTIONS_BY_LANG[selectedLanguage] || SUGGESTIONS_BY_LANG['en'];

  return (
    <div className="flex h-[740px] max-h-[85vh] bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
      {/* ── Collapsible Sidebar ── */}
      <ChatSidebar
        conversations={conversations}
        activeConversationId={activeConversationId}
        onSelectConversation={selectConversation}
        onNewChat={startNewChat}
        onRenameConversation={handleRenameConversation}
        onDeleteConversation={handleDeleteConversation}
        isOpen={sidebarOpen}
        onToggle={() => setSidebarOpen(!sidebarOpen)}
      />

      {/* ── Main Chat Area ── */}
      <div className="flex-1 flex flex-col min-w-0 bg-slate-50/40">
        {/* Top Header Bar */}
        <div className="px-4 py-2.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            {!sidebarOpen && (
              <button
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100 transition-colors"
                title="Open conversation history"
              >
                <PanelLeft className="w-4 h-4" />
              </button>
            )}

            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" />
              <h3 className="text-xs font-bold text-slate-900 truncate" title={activeTitle}>
                {activeTitle}
              </h3>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Language Selector Dropdown */}
            <div className="flex items-center gap-1 bg-slate-50 border border-slate-200 rounded-lg px-2 py-1">
              <Languages className="w-3.5 h-3.5 text-forest-700" />
              <select
                value={selectedLanguage}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
                title="Select interaction language"
              >
                {SUPPORTED_VOICE_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.flag} {l.nativeName} ({l.name})
                  </option>
                ))}
              </select>
            </div>

            {/* Continuous Voice Conversation Toggle */}
            <button
              onClick={() => {
                const nextMode = !continuousVoiceMode;
                setContinuousVoiceMode(nextMode);
                if (nextMode) {
                  setAutoPlayAudio(true);
                  startListening();
                } else {
                  stopListening();
                  stopSpeech();
                }
              }}
              className={`flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium border transition-colors ${
                continuousVoiceMode
                  ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
              }`}
              title="Toggle continuous hands-free voice dialogue"
            >
              <Radio className={`w-3.5 h-3.5 ${continuousVoiceMode ? 'text-emerald-600 animate-pulse' : 'text-slate-400'}`} />
              <span className="hidden md:inline">Voice Mode</span>
            </button>

            {/* Auto Audio Playback Toggle */}
            <button
              onClick={() => setAutoPlayAudio(!autoPlayAudio)}
              className={`p-1.5 rounded-lg border text-xs transition-colors ${
                autoPlayAudio
                  ? 'bg-forest-50 border-forest-200 text-forest-800'
                  : 'bg-white border-slate-200 text-slate-400'
              }`}
              title={autoPlayAudio ? 'Voice response enabled (Click to mute)' : 'Voice response muted (Click to enable)'}
            >
              {autoPlayAudio ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
            </button>

            {/* New Chat Button */}
            <button
              onClick={startNewChat}
              className="flex items-center gap-1 px-2.5 py-1 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg text-xs font-medium transition-colors"
              title="Start a new chat"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Chat</span>
            </button>
          </div>
        </div>

        {/* Live Voice Audio Status Bar (When Speaking or Listening) */}
        {(isListening || isSpeaking) && (
          <div className="px-4 py-2 bg-gradient-to-r from-emerald-50 to-amber-50 border-b border-emerald-100 flex items-center justify-between text-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              {isListening && (
                <>
                  <span className="relative flex h-2.5 w-2.5">
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                    <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
                  </span>
                  <span className="font-semibold text-red-700">
                    Listening in {currentLangConfig.nativeName} ({recordingSeconds}s)...
                  </span>
                  {interimTranscript && (
                    <span className="text-slate-600 italic truncate max-w-xs sm:max-w-md">
                      "{interimTranscript}"
                    </span>
                  )}
                </>
              )}

              {isSpeaking && (
                <>
                  <Volume2 className="w-4 h-4 text-emerald-600 animate-bounce" />
                  <span className="font-semibold text-emerald-800">
                    Speaking in {currentLangConfig.nativeName}...
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {isSpeaking && (
                <>
                  <button
                    onClick={isPaused ? resumeSpeech : pauseSpeech}
                    className="p-1 text-slate-600 hover:text-slate-900 rounded bg-white border border-slate-200"
                    title={isPaused ? 'Resume voice' : 'Pause voice'}
                  >
                    {isPaused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                  </button>
                  <button
                    onClick={stopSpeech}
                    className="p-1 text-slate-600 hover:text-red-700 rounded bg-white border border-slate-200"
                    title="Stop speech"
                  >
                    <Square className="w-3 h-3 fill-current" />
                  </button>
                </>
              )}

              {isListening && (
                <button
                  onClick={stopListening}
                  className="px-2 py-0.5 bg-red-600 text-white font-semibold rounded text-[11px] hover:bg-red-700 transition-colors shadow-2xs"
                >
                  Done Speaking
                </button>
              )}
            </div>
          </div>
        )}

        {/* Messages or Empty State */}
        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {messages.length === 0 ? (
            <div className="h-full flex flex-col justify-center items-center text-center max-w-lg mx-auto py-8 px-4">
              <div className="w-12 h-12 rounded-2xl bg-forest-800 text-white flex items-center justify-center shadow-md mb-3">
                <Sparkles className="w-6 h-6 text-emerald-300" />
              </div>

              <h2 className="text-lg font-bold text-slate-900">
                {selectedLanguage === 'kn' && 'ನಮಸ್ಕಾರ! ಅಗ್ರಿಮೈಂಡ್ ಎಐಗೆ ಸ್ವಾಗತ'}
                {selectedLanguage === 'hi' && 'नमस्ते! एग्रीमाइंड एआई में आपका स्वागत है'}
                {selectedLanguage === 'te' && 'నమస్కారం! అగ్రిమైండ్ AI కి స్వాగతం'}
                {selectedLanguage === 'ta' && 'வணக்கம்! அக்ரிமைண்ட் AI-க்கு வரவேற்கிறோம்'}
                {selectedLanguage === 'en' && 'Namaste! Welcome to AgriMind AI'}
              </h2>
              <p className="text-xs text-slate-500 mt-1 max-w-md">
                {selectedLanguage === 'kn' &&
                  'ನಿಮ್ಮ ಭಾಷೆಯಲ್ಲಿ ಮಾತನಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ. ಬೆಳೆ ರೋಗಗಳು, ಗೊಬ್ಬರದ ಪ್ರಮಾಣ ಮತ್ತು ಹವಾಮಾನ ಮಾಹಿತಿಯನ್ನು ಪಡೆಯಿರಿ.'}
                {selectedLanguage === 'hi' &&
                  'अपनी भाषा में बोलें या लिखें। फसल सुरक्षा, खाद प्रबंधन और सरकारी योजनाओं की सटीक जानकारी पाएं।'}
                {selectedLanguage === 'te' &&
                  'మీ స్వంత భాషలో మాట్లాడండి లేదా టైప్ చేయండి. పంట సమస్యలు మరియు ఎరువుల వివరాలను తెలుసుకోండి.'}
                {selectedLanguage === 'ta' &&
                  'உங்கள் தாய்மொழியில் பேசுங்கள் அல்லது தட்டச்சு செய்யுங்கள். பயிர் பாதுகாப்பு மற்றும் உர ஆலோசனைகளைப் பெறுங்கள்.'}
                {selectedLanguage === 'en' &&
                  'Ask or speak in your preferred language about crop health, fertilizer dosages, pest management, and official ICAR manuals.'}
              </p>

              {/* Suggested Questions Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 mt-6 w-full text-left">
                {suggestions.map((item, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(item.prompt, 'text')}
                    className="p-3 rounded-xl border border-slate-200/90 bg-white hover:border-forest-500 hover:bg-forest-50/40 text-left transition-all shadow-2xs group"
                  >
                    <div className="flex items-center gap-2">
                      <span className="text-base">{item.icon}</span>
                      <span className="text-xs font-semibold text-slate-800 group-hover:text-forest-900">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <>
              {messages.map((msg) => (
                <MessageBubble
                  key={msg.id}
                  message={msg}
                  onSpeak={speakText}
                  isCurrentlySpeaking={isSpeaking && activeSpeechText === (msg.speechText || msg.content)}
                  onStopSpeech={stopSpeech}
                />
              ))}
              {loading && <TypingIndicator />}
              <div ref={bottomRef} />
            </>
          )}
        </div>

        {/* Voice Error Banner */}
        {voiceError && (
          <div className="mx-4 mb-2 p-2.5 bg-amber-50 border border-amber-200 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-800 animate-fadeIn">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>{voiceError}</span>
            </div>
            <button
              onClick={() => setVoiceError(null)}
              className="p-1 text-amber-700 hover:bg-amber-100 rounded"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* General Error Banner with Retry */}
        {error && (
          <div className="mx-4 mb-2 p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between gap-2 text-xs text-red-700">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{error}</span>
            </div>
            {lastFailedPrompt && (
              <button
                onClick={() => handleSend(lastFailedPrompt)}
                className="flex items-center gap-1 font-semibold text-red-800 hover:underline shrink-0"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Retry</span>
              </button>
            )}
          </div>
        )}

        {/* Bottom Input Area with Microphone */}
        <div className="p-3 bg-white border-t border-slate-200/80">
          <div
            className={`flex items-end gap-2 bg-slate-50 border rounded-2xl p-2 transition-all ${
              isListening
                ? 'border-red-400 ring-2 ring-red-100 bg-red-50/20'
                : 'border-slate-200/90 focus-within:border-forest-600 focus-within:ring-1 focus-within:ring-forest-600'
            }`}
          >
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                isListening
                  ? `Listening in ${currentLangConfig.nativeName}... speak now`
                  : `Ask in ${currentLangConfig.nativeName} or English (or click mic to speak)…`
              }
              className="flex-1 bg-transparent border-0 resize-none text-xs text-slate-800 placeholder-slate-400 focus:outline-none max-h-28 py-1.5 px-1 leading-relaxed"
            />

            {/* Microphone Button (Speech to Text) */}
            <button
              type="button"
              onClick={() => {
                if (isListening) {
                  stopListening();
                } else {
                  startListening();
                }
              }}
              className={`p-2 rounded-xl transition-all shrink-0 ${
                isListening
                  ? 'bg-red-600 text-white animate-pulse shadow-md ring-2 ring-red-300'
                  : 'bg-slate-200 hover:bg-forest-100 text-slate-700 hover:text-forest-900'
              }`}
              title={isListening ? 'Click to stop listening' : `Speak in ${currentLangConfig.nativeName}`}
            >
              {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {/* Send Button */}
            <button
              onClick={() => handleSend(undefined, isListening ? 'voice' : 'text')}
              disabled={loading || !input.trim()}
              className="p-2 bg-forest-800 hover:bg-forest-900 disabled:bg-slate-200 disabled:text-slate-400 text-white rounded-xl transition-colors shrink-0 shadow-2xs"
              title="Send message"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="mt-1.5 flex items-center justify-between px-2 text-[10px] text-slate-400">
            <span className="flex items-center gap-1">
              <span>Selected:</span>
              <span className="font-semibold text-slate-700">{currentLangConfig.nativeName}</span>
              <span>· Tap mic to speak</span>
            </span>
            <span className="text-emerald-700 font-medium">Persistent Context &amp; Memory</span>
          </div>
        </div>
      </div>
    </div>
  );
};
