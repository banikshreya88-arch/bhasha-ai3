import { useRef, useState } from 'react';
import { Mic, MicOff, VolumeX, X } from 'lucide-react';
import { connectGeminiLive, type LiveSessionHandle } from '../lib/geminiLive';
import { isBrowserSpeechSupported, startFallbackListening, stopSpeaking } from '../lib/voiceFallback';

interface Props {
  open: boolean;
  onClose: () => void;
  language: 'bn' | 'en';
  onSendTranscript: (text: string) => void;
}

export function VoicePanel({ open, onClose, language, onSendTranscript }: Props) {
  const [engine, setEngine] = useState<'live' | 'fallback'>('fallback');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState<Array<{ who: string; text: string }>>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const liveRef = useRef<LiveSessionHandle | null>(null);

  if (!open) return null;

  async function startSession() {
    setError('');
    if (engine === 'live') {
      const handle = await connectGeminiLive({
        onStatus: setStatus,
        onTranscript: (speaker, text) => setTranscript((t) => [...t, { who: speaker, text }]),
        onError: (msg) => {
          setError(msg);
          setEngine('fallback');
          setStatus('idle');
        },
      });
      liveRef.current = handle;
      return;
    }

    if (!isBrowserSpeechSupported()) {
      setError('এই browser-এ Speech Recognition support নেই।');
      return;
    }
    setStatus('listening');
    stopRef.current = startFallbackListening(
      language === 'bn' ? 'bn-BD' : 'en-US',
      (text, isFinal) => {
        if (isFinal) {
          setTranscript((t) => [...t, { who: 'you', text }]);
          onSendTranscript(text);
        }
      },
      (msg) => {
        setError(msg);
        setStatus('idle');
      },
      () => setStatus('idle')
    );
  }

  function stopAll() {
    stopRef.current?.();
    liveRef.current?.stop();
    stopSpeaking();
    setStatus('idle');
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/70 grid place-items-center p-4">
      <div className="glass-card rounded-3xl max-w-md w-full p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold">Voice AI</h2>
          <button
            onClick={() => {
              stopAll();
              onClose();
            }}
            aria-label="Close Voice AI"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs">
          <button
            onClick={() => setEngine('live')}
            className={`py-2 rounded-xl font-semibold cursor-pointer ${
              engine === 'live' ? 'bg-indigo-500 text-white' : 'glass-card'
            }`}
          >
            Gemini Live (Beta)
          </button>
          <button
            onClick={() => setEngine('fallback')}
            className={`py-2 rounded-xl font-semibold cursor-pointer ${
              engine === 'fallback' ? 'bg-fuchsia-600 text-white' : 'glass-card'
            }`}
          >
            Browser STT/TTS Fallback
          </button>
        </div>

        <p className="text-xs opacity-80">
          {engine === 'live'
            ? 'Ephemeral token ও WebSocket চালু থাকলে true barge-in চলবে; না থাকলে Fallback-এ নামবে।'
            : 'এটি সাধারণ Speech-to-Text + Text-to-Speech fallback—true Gemini Live নয়।'}
        </p>

        <div className="flex items-center gap-2">
          <button
            onClick={status === 'idle' ? startSession : stopAll}
            className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-indigo-600 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {status === 'idle' ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            {status === 'idle' ? 'শুরু করুন' : `বন্ধ করুন (${status})`}
          </button>
          <button onClick={stopSpeaking} className="p-2.5 glass-card rounded-full" aria-label="Mute speech">
            <VolumeX className="w-4 h-4" />
          </button>
        </div>

        {error && <p className="text-xs text-amber-300 bg-amber-500/10 p-2.5 rounded-xl">{error}</p>}

        <div className="max-h-44 overflow-y-auto space-y-1.5 text-xs">
          {transcript.map((item, i) => (
            <div key={i} className="glass-card rounded-xl p-2">
              <strong>{item.who}:</strong> {item.text}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
