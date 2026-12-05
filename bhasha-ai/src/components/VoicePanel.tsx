import { useRef, useState } from 'react';
import { Mic, MicOff, VolumeX, X } from 'lucide-react';
import { connectBhashaLive, type LiveSessionHandle } from '../lib/bhashaLive';
import { isBrowserSpeechSupported, startFallbackListening, stopSpeaking } from '../lib/voiceFallback';

interface Props {
  open: boolean;
  onClose: () => void;
  onSendTranscript: (text: string) => void;
}

export function VoicePanel({ open, onClose, onSendTranscript }: Props) {
  const [mode, setMode] = useState<'live' | 'standard'>('live');
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [transcript, setTranscript] = useState<Array<{ who: string; text: string }>>([]);
  const stopRef = useRef<(() => void) | null>(null);
  const liveRef = useRef<LiveSessionHandle | null>(null);

  if (!open) return null;

  async function startSession() {
    setError('');
    if (mode === 'live') {
      const handle = await connectBhashaLive({
        onStatus: setStatus,
        onTranscript: (speaker, text) => setTranscript((t) => [...t, { who: speaker, text }]),
        onError: (msg) => {
          setError(msg);
          setStatus('idle');
        },
      });
      liveRef.current = handle;
      return;
    }

    if (!isBrowserSpeechSupported()) {
      setError('Speech recognition is unavailable in this browser.');
      return;
    }
    setStatus('listening');
    stopRef.current = startFallbackListening(
      navigator.language || 'en-US',
      (text, isFinal) => {
        if (isFinal) {
          setTranscript((t) => [...t, { who: 'You', text }]);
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
    liveRef.current = null;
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
            onClick={() => {
              stopAll();
              setMode('live');
            }}
            className={`py-2 rounded-xl font-semibold cursor-pointer ${
              mode === 'live' ? 'bg-indigo-500 text-white' : 'glass-card'
            }`}
          >
            Real-Time Voice
          </button>
          <button
            onClick={() => {
              stopAll();
              setMode('standard');
            }}
            className={`py-2 rounded-xl font-semibold cursor-pointer ${
              mode === 'standard' ? 'bg-fuchsia-600 text-white' : 'glass-card'
            }`}
          >
            Standard Fallback
          </button>
        </div>

        <p className="text-xs opacity-80">
          {mode === 'live'
            ? 'Two-way live audio with interruption: start speaking anytime to cut in.'
            : 'Turn-based speech fallback when real-time audio is unavailable.'}
        </p>

        <div className="flex items-center gap-2">
          <button
            onClick={status === 'idle' ? startSession : stopAll}
            className="flex-1 py-2.5 rounded-full bg-gradient-to-r from-fuchsia-500 to-indigo-600 text-white text-sm font-semibold flex items-center justify-center gap-2 cursor-pointer"
          >
            {status === 'idle' ? <Mic className="w-4 h-4" /> : <MicOff className="w-4 h-4" />}
            {status === 'idle' ? 'Start Session' : `Stop (${status})`}
          </button>
          <button
            onClick={() => {
              liveRef.current?.interrupt();
              stopSpeaking();
            }}
            className="p-2.5 glass-card rounded-full"
            aria-label="Interrupt audio"
          >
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
