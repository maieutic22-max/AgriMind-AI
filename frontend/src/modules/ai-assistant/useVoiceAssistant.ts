/**
 * useVoiceAssistant.ts
 * Unified Web Speech API hook for Speech-to-Text (STT) and Text-to-Speech (TTS).
 * Provides robust error handling, permission checks, pause/resume, and natural speech playback.
 */

import { useState, useEffect, useRef, useCallback } from 'react';
import { getLanguageConfig } from './languages';

export interface UseVoiceAssistantProps {
  languageCode: string;
  onTranscriptionComplete?: (text: string) => void;
  onSpeechEnd?: () => void;
}

export function useVoiceAssistant({
  languageCode,
  onTranscriptionComplete,
  onSpeechEnd,
}: UseVoiceAssistantProps) {
  const [isListening, setIsListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [activeSpeechText, setActiveSpeechText] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isSTTSupported, setIsSTTSupported] = useState(true);
  const [isTTSSupported, setIsTTSSupported] = useState(true);

  // References
  const recognitionRef = useRef<any>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const currentUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const onTranscriptionCompleteRef = useRef(onTranscriptionComplete);
  onTranscriptionCompleteRef.current = onTranscriptionComplete;
  const onSpeechEndRef = useRef(onSpeechEnd);
  onSpeechEndRef.current = onSpeechEnd;

  const currentLang = getLanguageConfig(languageCode);

  // Check Web Speech API availability
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setIsSTTSupported(Boolean(SpeechRecognition));
    setIsTTSSupported('speechSynthesis' in window);
  }, []);

  // Timer for recording duration
  useEffect(() => {
    if (isListening) {
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isListening]);

  // Clean stop of all speech synthesis when unmounting or switching languages
  useEffect(() => {
    return () => {
      if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch (_) {}
      }
    };
  }, [languageCode]);

  // ─── SPEECH TO TEXT ──────────────────────────────────────────────────────────

  const startListening = useCallback(() => {
    setVoiceError(null);
    setTranscript('');
    setInterimTranscript('');

    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setVoiceError(
        'Speech recognition is not supported in this browser. Please use Chrome, Edge, or an Android browser.'
      );
      return;
    }

    // Cancel any active TTS playback so farmer isn't speaking over assistant
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
    }

    try {
      const recognition = new SpeechRecognition();
      recognitionRef.current = recognition;

      recognition.continuous = false; // Turn-based listening
      recognition.interimResults = true; // Show live interim words
      recognition.lang = currentLang.speechRecognitionLang;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setVoiceError(null);
      };

      recognition.onresult = (event: any) => {
        let finalTrans = '';
        let interimTrans = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTrans += event.results[i][0].transcript;
          } else {
            interimTrans += event.results[i][0].transcript;
          }
        }

        if (finalTrans) {
          setTranscript((prev) => (prev ? `${prev} ${finalTrans}` : finalTrans));
          setInterimTranscript('');
          if (onTranscriptionCompleteRef.current) {
            onTranscriptionCompleteRef.current(finalTrans.trim());
          }
        } else {
          setInterimTranscript(interimTrans);
        }
      };

      recognition.onerror = (event: any) => {
        console.warn('SpeechRecognition error:', event.error);
        if (event.error === 'not-allowed') {
          setVoiceError('Microphone access was denied. Please allow microphone permissions in your browser.');
        } else if (event.error === 'no-speech') {
          setVoiceError('No speech detected. Please speak clearly into your microphone.');
        } else if (event.error === 'network') {
          setVoiceError('Speech recognition service network error. Please check your internet connection.');
        } else {
          setVoiceError(`Voice input error: ${event.error}`);
        }
        setIsListening(false);
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognition.start();
    } catch (err: any) {
      console.error('Failed to initialize speech recognition:', err);
      setVoiceError('Failed to start microphone: ' + (err.message || 'unknown error'));
      setIsListening(false);
    }
  }, [currentLang]);

  const stopListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch (_) {}
    }
    setIsListening(false);
  }, []);

  const cancelListening = useCallback(() => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.abort();
      } catch (_) {}
    }
    setIsListening(false);
    setTranscript('');
    setInterimTranscript('');
  }, []);

  // ─── TEXT TO SPEECH ──────────────────────────────────────────────────────────

  const speakText = useCallback(
    (textToSpeak: string) => {
      setVoiceError(null);
      if (!('speechSynthesis' in window)) {
        setVoiceError('Text-to-speech is not supported by your browser.');
        return;
      }

      // If user is currently speaking, don't play
      if (isListening) {
        stopListening();
      }

      // Stop any prior ongoing speech
      window.speechSynthesis.cancel();

      if (!textToSpeak || !textToSpeak.trim()) {
        return;
      }

      const utterance = new SpeechSynthesisUtterance(textToSpeak);
      currentUtteranceRef.current = utterance;
      setActiveSpeechText(textToSpeak);

      // Select matching voice for language
      const voices = window.speechSynthesis.getVoices();
      const preferred = currentLang.speechSynthesisVoicePrefix;
      const matchedVoice = voices.find((v) =>
        preferred.some((prefix) => v.lang.startsWith(prefix) || v.name.toLowerCase().includes(prefix.toLowerCase()))
      );

      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
      utterance.lang = currentLang.speechRecognitionLang;
      utterance.rate = 0.95; // Slightly slower, clear conversational pace for farmers
      utterance.pitch = 1.0;

      utterance.onstart = () => {
        setIsSpeaking(true);
        setIsPaused(false);
      };

      utterance.onend = () => {
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSpeechText(null);
        if (onSpeechEndRef.current) {
          onSpeechEndRef.current();
        }
      };

      utterance.onerror = (e) => {
        // 'interrupted' is common when cancelled by user action
        if (e.error !== 'interrupted' && e.error !== 'canceled') {
          console.warn('SpeechSynthesis error:', e.error);
          setVoiceError('Voice playback error: ' + e.error);
        }
        setIsSpeaking(false);
        setIsPaused(false);
        setActiveSpeechText(null);
      };

      window.speechSynthesis.speak(utterance);
    },
    [currentLang, isListening, stopListening]
  );

  const pauseSpeech = useCallback(() => {
    if ('speechSynthesis' in window && isSpeaking && !isPaused) {
      window.speechSynthesis.pause();
      setIsPaused(true);
    }
  }, [isSpeaking, isPaused]);

  const resumeSpeech = useCallback(() => {
    if ('speechSynthesis' in window && isSpeaking && isPaused) {
      window.speechSynthesis.resume();
      setIsPaused(false);
    }
  }, [isSpeaking, isPaused]);

  const stopSpeech = useCallback(() => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
      setIsPaused(false);
      setActiveSpeechText(null);
    }
  }, []);

  return {
    isListening,
    transcript,
    interimTranscript,
    recordingSeconds,
    isSpeaking,
    isPaused,
    activeSpeechText,
    voiceError,
    setVoiceError,
    isSTTSupported,
    isTTSSupported,
    startListening,
    stopListening,
    cancelListening,
    speakText,
    pauseSpeech,
    resumeSpeech,
    stopSpeech,
  };
}
