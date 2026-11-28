/**
 * RAGKnowledgePanel.tsx
 * D28 & D30 – Agricultural RAG Knowledge System & Multilingual Voice Query
 *
 * Dedicated RAG query & document citation interface:
 * - Farmers ask direct agronomic doubts (pests, diseases, fertilizer dosage, cultivation)
 * - Multilingual Voice Input (STT) for Kannada, Hindi, Telugu, Tamil, and English
 * - Conversational Text-to-Speech (TTS) for the verified answer with Play/Pause/Stop
 * - Connects to POST /api/v1/rag/query and GET /api/v1/rag/status
 * - Displays grounded agronomic advisory with verified document and page number citations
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
  Mic,
  MicOff,
  Volume2,
  Square,
  Languages,
  Pause,
  Play,
  X,
} from 'lucide-react';
import { ragApi } from './assistantApi';
import { FormattedMessage } from './FormattedMessage';
import { SUPPORTED_VOICE_LANGUAGES, getLanguageConfig } from './languages';
import { useVoiceAssistant } from './useVoiceAssistant';
import type { RAGCitation, RAGQueryResponse, RAGStatusResponse } from './types';

const SAMPLE_QUERIES_BY_LANG: Record<string, string[]> = {
  en: [
    'Maize seed rate, spacing and fertilizer dosage',
    'How to identify and control stem borer in Kharif crops?',
    'Chilli leaf curl and anthracnose pest management',
    'Soybean weed control and critical irrigation stages',
  ],
  kn: [
    'ಮೆಕ್ಕೆಜೋಳ ಬಿತ್ತನೆ ಬೀಜದ ಪ್ರಮಾಣ ಮತ್ತು ಗೊಬ್ಬರದ ವಿವರಗಳು',
    'ಖಾರೀಫ್ ಬೆಳೆಗಳಲ್ಲಿ ಕಾಂಡ ಕೊರೆಯುವ ಹುಳುವಿನ ನಿಯಂತ್ರಣ ಹೇಗೆ?',
    'ಮೆಣಸಿನಕಾಯಿ ಎಲೆ ಮುದುರು ರೋಗಕ್ಕೆ ಯಾವ ಔಷಧಿ ಸಿಂಪಡಿಸಬೇಕು?',
    'ಟೊಮೇಟೊ ಬೆಳೆಗೆ ಹನಿ ನೀರಾವರಿ ಮತ್ತು ರಸಗೊಬ್ಬರ ನಿರ್ವಹಣೆ',
  ],
  hi: [
    'मक्का के लिए बीज दर, दूरी और खाद की मात्रा',
    'खरीफ फसलों में तना छेदक कीट की पहचान और रोकथाम',
    'मिर्च में मरोड़िया (पत्ती मुड़ना) रोग का जैविक और रासायनिक उपचार',
    'सोयाबीन में खरपतवार नियंत्रण और सिंचाई की अवस्थाएं',
  ],
  te: [
    'మొక్కజొన్న విత్తన మోతాదు మరియు ఎరువుల సమగ్ర యాజమాన్యం',
    'ఖరీఫ్ పంటలలో కాండం తొలుచు పురుగు నివారణ పద్ధతులు',
    'మిరప పంటలో ఆకు ముడుత మరియు తెగుళ్ల నివారణ',
    'టమోటా సాగులో సమగ్ర పోషక యాజమాన్యం',
  ],
  ta: [
    'மக்காச்சோள விதை அளவு, இடைவெளி மற்றும் உர பரிந்துரை',
    'காரீஃப் பயிர்களில் தண்டு துளைப்பான் பூச்சி கட்டுப்பாடு',
    'மிளகாய் இலை சுருட்டல் மற்றும் நோய்களை கட்டுப்படுத்தும் முறை',
    'தக்காளி சாகுபடியில் உர அட்டவணை மற்றும் நீர் மேலாண்மை',
  ],
};

export const RAGKnowledgePanel: React.FC = () => {
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<RAGStatusResponse | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [queryLoading, setQueryLoading] = useState(false);
  const [result, setResult] = useState<RAGQueryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expandedCitation, setExpandedCitation] = useState<string | null>(null);
  const [showDiagnostics, setShowDiagnostics] = useState(false);

  // Selected language for RAG (persisted with general voice preference)
  const [selectedLanguage, setSelectedLanguage] = useState<string>(() => {
    return localStorage.getItem('agrimind_voice_language') || 'en';
  });

  const currentLangConfig = getLanguageConfig(selectedLanguage);

  // Voice STT & TTS Hook for RAG
  const {
    isListening,
    recordingSeconds,
    interimTranscript,
    isSpeaking,
    isPaused,
    voiceError,
    setVoiceError,
    startListening,
    stopListening,
    speakText,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
  } = useVoiceAssistant({
    languageCode: selectedLanguage,
    onTranscriptionComplete: (finalText) => {
      setQuery((prev) => (prev ? `${prev} ${finalText}` : finalText));
      // Auto-trigger search after voice input
      setTimeout(() => {
        handleSearch(finalText, 'voice');
      }, 300);
    },
  });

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

  const handleLanguageChange = (langCode: string) => {
    setSelectedLanguage(langCode);
    localStorage.setItem('agrimind_voice_language', langCode);
    stopSpeech();
    stopListening();
  };

  const handleSearch = async (searchQuery: string, inputMethod: 'text' | 'voice' = 'text') => {
    const trimmed = searchQuery.trim();
    if (!trimmed || queryLoading) return;

    stopSpeech();
    if (isListening) stopListening();

    setQuery(trimmed);
    setQueryLoading(true);
    setError(null);
    setResult(null);

    try {
      const res = await ragApi.queryKnowledge(trimmed, 4, selectedLanguage, inputMethod);
      setResult(res);

      // Auto-speak answer if submitted via voice
      if (inputMethod === 'voice' && res.answer) {
        speakText(res.speech_text || res.answer);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to query agricultural knowledge base.';
      setError(msg);
    } finally {
      setQueryLoading(false);
    }
  };

  const sampleList = SAMPLE_QUERIES_BY_LANG[selectedLanguage] || SAMPLE_QUERIES_BY_LANG['en'];

  return (
    <div className="space-y-4">
      {/* ── Farmer Knowledge Search Header ── */}
      <div className="bg-forest-50/70 border border-forest-100 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-forest-800 text-white flex items-center justify-center shrink-0">
            <BookOpen className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-bold text-forest-950 text-sm">
              Verified Agricultural Manuals &amp; Agronomy Doubts
            </h3>
            <p className="text-[11px] text-forest-700/80 mt-0.5">
              Ask your agricultural doubts regarding crop pests, disease identification, fertilizer doses, and package of practices.
            </p>
          </div>
        </div>

        {/* Language Selector */}
        <div className="flex items-center gap-1.5 self-start sm:self-center bg-white border border-forest-200 rounded-xl px-2.5 py-1.5 shadow-2xs">
          <Languages className="w-3.5 h-3.5 text-forest-700" />
          <select
            value={selectedLanguage}
            onChange={(e) => handleLanguageChange(e.target.value)}
            className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-none cursor-pointer"
            title="Select language for agricultural manuals"
          >
            {SUPPORTED_VOICE_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.flag} {l.nativeName} ({l.name})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* ── Search Input with Voice Microphone ── */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3">
        {/* Live Voice Listening Bar */}
        {isListening && (
          <div className="p-2.5 bg-red-50 border border-red-200 rounded-xl flex items-center justify-between text-xs animate-fadeIn">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-red-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-red-500"></span>
              </span>
              <span className="font-semibold text-red-700">
                Listening in {currentLangConfig.nativeName} ({recordingSeconds}s)... speak your agricultural question
              </span>
              {interimTranscript && (
                <span className="text-slate-600 italic truncate max-w-xs sm:max-w-md">
                  "{interimTranscript}"
                </span>
              )}
            </div>
            <button
              onClick={stopListening}
              className="px-2.5 py-1 bg-red-600 hover:bg-red-700 text-white font-semibold rounded-lg text-[11px] transition-colors"
            >
              Done
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSearch(query, 'text');
          }}
          className="flex items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Ask your agricultural doubt in ${currentLangConfig.nativeName} or English (or click mic)...`}
              className={`w-full pl-9 pr-3 py-2.5 text-xs border rounded-xl focus:outline-none transition-all ${
                isListening
                  ? 'border-red-400 ring-2 ring-red-100 bg-red-50/10'
                  : 'border-slate-200 focus:ring-1 focus:ring-emerald-500'
              }`}
            />
          </div>

          {/* Voice Input Microphone Button */}
          <button
            type="button"
            onClick={() => {
              if (isListening) {
                stopListening();
              } else {
                startListening();
              }
            }}
            className={`p-2.5 rounded-xl transition-all shrink-0 ${
              isListening
                ? 'bg-red-600 text-white animate-pulse shadow-md ring-2 ring-red-300'
                : 'bg-slate-100 hover:bg-forest-100 text-slate-700 hover:text-forest-900 border border-slate-200'
            }`}
            title={isListening ? 'Stop listening' : `Speak in ${currentLangConfig.nativeName}`}
          >
            {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
          </button>

          {/* Consult Manuals Submit Button */}
          <button
            type="submit"
            disabled={queryLoading || !query.trim()}
            className="px-4 py-2.5 bg-forest-800 hover:bg-forest-900 text-white rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors disabled:opacity-50 shrink-0"
          >
            {queryLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            <span>Consult Manuals</span>
          </button>
        </form>

        {/* Quick Sample Queries */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] text-slate-400 font-medium">Quick suggestions ({currentLangConfig.nativeName}):</span>
          {sampleList.map((sample, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => handleSearch(sample, 'text')}
              className="text-[10px] bg-slate-100 hover:bg-emerald-50 hover:text-emerald-700 text-slate-600 px-2.5 py-1 rounded-lg transition-colors border border-slate-200/60"
            >
              {sample}
            </button>
          ))}
        </div>
      </div>

      {/* ── Voice Error Banner ── */}
      {voiceError && (
        <div className="bg-amber-50 border border-amber-200 text-amber-800 rounded-xl p-3 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>{voiceError}</span>
          </div>
          <button onClick={() => setVoiceError(null)} className="p-1 hover:bg-amber-100 rounded">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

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
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-emerald-600" />
              <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                ICAR &amp; Agronomy Evidence-Grounded Advisory
              </h3>
            </div>

            <div className="flex items-center gap-2">
              {/* Voice Read Aloud Button */}
              <button
                type="button"
                onClick={() => {
                  if (isSpeaking) {
                    stopSpeech();
                  } else {
                    speakText(result.speech_text || result.answer);
                  }
                }}
                className={`flex items-center gap-1.5 text-xs px-3 py-1 rounded-full font-semibold transition-colors ${
                  isSpeaking
                    ? 'bg-amber-100 text-amber-900 hover:bg-amber-200 border border-amber-300'
                    : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
                }`}
                title={isSpeaking ? 'Stop voice readout' : `Listen in ${currentLangConfig.nativeName}`}
              >
                {isSpeaking ? (
                  <>
                    <Square className="w-3 h-3 fill-current" />
                    <span>Stop Reading</span>
                  </>
                ) : (
                  <>
                    <Volume2 className="w-3.5 h-3.5" />
                    <span>Listen Aloud</span>
                  </>
                )}
              </button>

              {/* Pause / Resume button while playing */}
              {isSpeaking && (
                <button
                  type="button"
                  onClick={isPaused ? resumeSpeech : pauseSpeech}
                  className="p-1 text-slate-600 hover:text-slate-900 bg-slate-100 rounded-full"
                  title={isPaused ? 'Resume voice' : 'Pause voice'}
                >
                  {isPaused ? <Play className="w-3.5 h-3.5" /> : <Pause className="w-3.5 h-3.5" />}
                </button>
              )}

              <div className="flex items-center gap-1.5 text-[10px] text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-full font-medium border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                <span>Verified Advisory</span>
              </div>
            </div>
          </div>

          {/* Answer text */}
          <div className="text-xs text-slate-800 leading-relaxed bg-slate-50/50 p-4 rounded-xl border border-slate-100">
            <FormattedMessage content={result.answer} />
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

      {/* ── Optional Developer / Admin Diagnostics (Hidden from normal farmer UI) ── */}
      <div className="pt-2 flex flex-col items-end">
        <button
          type="button"
          onClick={() => setShowDiagnostics(!showDiagnostics)}
          className="text-[10px] text-slate-400 hover:text-slate-600 flex items-center gap-1 font-medium transition-colors select-none"
        >
          <Database className="w-3 h-3 text-slate-400" />
          <span>{showDiagnostics ? 'Hide Technical Diagnostics' : 'Technical Diagnostics (Admin)'}</span>
        </button>

        {showDiagnostics && (
          <div className="mt-2 w-full bg-slate-50 border border-slate-200 rounded-xl p-3 text-[11px] text-slate-600 space-y-1.5">
            <div className="flex items-center justify-between border-b border-slate-200/80 pb-1.5 text-[10px] text-slate-500 font-mono">
              <span>Vector Store: FAISS ({status?.is_indexed ? 'Active' : 'Pending'})</span>
              <span>Embeddings: {status?.embedding_model || 'all-MiniLM-L6-v2 (384d)'}</span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span>PDF Manuals: <strong className="text-slate-800">{statusLoading ? '...' : (status?.total_pdfs ?? 0)}</strong></span>
              <span>Indexed Chunks: <strong className="text-slate-800">{statusLoading ? '...' : (status?.total_chunks ?? 0)}</strong></span>
              <span>LLM Engine: <strong className="text-slate-800">Groq</strong></span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
