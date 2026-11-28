/**
 * languages.ts
 * Supported Indian agricultural languages for AgriMind AI D30 Voice Assistant.
 */

export interface VoiceLanguage {
  code: string;
  name: string;
  nativeName: string;
  speechRecognitionLang: string; // BCP 47 code for webkitSpeechRecognition
  speechSynthesisVoicePrefix: string[]; // Preferred voice names/locales
  samplePrompt: string;
  flag: string;
}

export const SUPPORTED_VOICE_LANGUAGES: VoiceLanguage[] = [
  {
    code: 'en',
    name: 'English',
    nativeName: 'English (Indian)',
    speechRecognitionLang: 'en-IN',
    speechSynthesisVoicePrefix: ['en-IN', 'en-US', 'en-GB', 'en'],
    samplePrompt: 'What fertilizer should I use for tomatoes?',
    flag: '🇮🇳'
  },
  {
    code: 'kn',
    name: 'Kannada',
    nativeName: 'ಕನ್ನಡ',
    speechRecognitionLang: 'kn-IN',
    speechSynthesisVoicePrefix: ['kn-IN', 'kn', 'Kannada'],
    samplePrompt: 'ನನ್ನ ಜಮೀನಿನಲ್ಲಿ ಟೊಮೇಟೊ ಬೆಳೆಯಲು ಯಾವ ಗೊಬ್ಬರ ಬಳಸಬೇಕು?',
    flag: '🟡'
  },
  {
    code: 'hi',
    name: 'Hindi',
    nativeName: 'हिंदी',
    speechRecognitionLang: 'hi-IN',
    speechSynthesisVoicePrefix: ['hi-IN', 'hi', 'Hindi'],
    samplePrompt: 'टमाटर की फसल में कौन सा खाद डालना चाहिए?',
    flag: '🇮🇳'
  },
  {
    code: 'te',
    name: 'Telugu',
    nativeName: 'తెలుగు',
    speechRecognitionLang: 'te-IN',
    speechSynthesisVoicePrefix: ['te-IN', 'te', 'Telugu'],
    samplePrompt: 'టమోటా పంటకు ఏ ఎరువు వేయాలి?',
    flag: '🇮🇳'
  },
  {
    code: 'ta',
    name: 'Tamil',
    nativeName: 'தமிழ்',
    speechRecognitionLang: 'ta-IN',
    speechSynthesisVoicePrefix: ['ta-IN', 'ta', 'Tamil'],
    samplePrompt: 'தக்காளி பயிருக்கு என்ன உரம் இட வேண்டும்?',
    flag: '🇮🇳'
  }
];

export function getLanguageConfig(code: string): VoiceLanguage {
  return SUPPORTED_VOICE_LANGUAGES.find((l) => l.code === code) || SUPPORTED_VOICE_LANGUAGES[0];
}
