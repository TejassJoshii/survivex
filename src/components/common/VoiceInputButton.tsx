import React, { useMemo, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { useAegis } from '../../context/AegisContext';
import type { LanguageCode } from '../../shared/contracts';

interface Props {
  onTranscript: (text: string) => void;
}

interface BrowserSpeechRecognition extends EventTarget {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

const SPEECH_LOCALE: Record<LanguageCode, string> = {
  en: 'en-IN',
  hi: 'hi-IN',
  mr: 'mr-IN'
};

export const VoiceInputButton: React.FC<Props> = ({ onTranscript }) => {
  const { language, t } = useAegis();
  const [listening, setListening] = useState(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  const SpeechCtor = useMemo(() => {
    if (typeof window === 'undefined') return undefined;
    const w = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
  }, []);

  const toggleVoice = () => {
    if (!SpeechCtor) return;

    if (listening && recognitionRef.current) {
      recognitionRef.current.stop();
      setListening(false);
      return;
    }

    const recognition = new SpeechCtor();
    recognition.lang = SPEECH_LOCALE[language];
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const first = event.results?.[0]?.[0]?.transcript;
      if (first) {
        onTranscript(first);
      }
    };
    recognition.onerror = () => setListening(false);
    recognition.onend = () => setListening(false);

    recognitionRef.current = recognition;
    setListening(true);
    try {
      recognition.start();
    } catch {
      setListening(false);
    }
  };

  if (!SpeechCtor) {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900/70 px-3 py-2 text-xs text-slate-400">
        <MicOff className="h-3.5 w-3.5" />
        {t.voiceUnsupported}
      </span>
    );
  }

  return (
    <button
      type="button"
      onClick={toggleVoice}
      data-testid="voice-input-btn"
      className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
        listening
          ? 'border-red-500 bg-red-600/20 text-red-200'
          : 'border-aegis-border bg-aegis-card text-slate-200 hover:bg-slate-800'
      }`}
    >
      <Mic className={`h-4 w-4 ${listening ? 'animate-pulse text-red-400' : ''}`} />
      <span>{listening ? t.voiceListening : t.voiceInputLabel}</span>
    </button>
  );
};
