import { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Keyboard, Mic, Settings, X } from 'lucide-react';
import { apiUrl } from '../lib/cloudClient';

interface Props {
  open: boolean;
  onClose: () => void;
  onSendTranscript?: (text: string) => void;
}

function downsampleTo16k(input: Float32Array, inputRate: number): number[] {
  const ratio = inputRate / 16000;
  const outLen = Math.floor(input.length / ratio);
  const out: number[] = new Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(input.length, Math.floor((i + 1) * ratio));
    let acc = 0;
    let count = 0;
    for (let j = start; j < end; j++) {
      acc += input[j];
      count++;
    }
    const s = Math.max(-1, Math.min(1, count ? acc / count : 0));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function int16ToBase64(samples: number[]): string {
  const pcm = Int16Array.from(samples);
  const bytes = new Uint8Array(pcm.buffer);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function pcm16Base64ToFloat(b64: string): Float32Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const view = new DataView(bytes.buffer);
  const out = new Float32Array(bytes.byteLength / 2);
  for (let i = 0; i < out.length; i++) out[i] = view.getInt16(i * 2, true) / 0x8000;
  return out;
}

export function VoicePanel({ open, onClose }: Props) {
  const [status, setStatus] = useState<'Connecting...' | 'Listening...' | 'Speaking...' | 'Unavailable'>('Connecting...');
  const [error, setError] = useState('');
  const [bars, setBars] = useState<number[]>(() => Array(18).fill(0.18));
  const cleanupRef = useRef<(() => void) | null>(null);
  const interruptRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;

    async function startCall() {
      setError('');
      setStatus('Connecting...');

      if (!navigator.mediaDevices?.getUserMedia) {
        setStatus('Unavailable');
        setError('Live microphone requires HTTPS and a modern browser.');
        return;
      }

      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        });
      } catch {
        setStatus('Unavailable');
        setError('Microphone permission denied.');
        return;
      }

      const tokenRes = await fetch(apiUrl('/api/live-token'), { method: 'POST' });
      const tokenData = (await tokenRes.json().catch(() => ({}))) as {
        available?: boolean;
        token?: string;
        wsEndpoint?: string;
        reason?: string;
      };

      if (cancelled || !tokenRes.ok || !tokenData.available || !tokenData.token || !tokenData.wsEndpoint) {
        stream.getTracks().forEach((t) => t.stop());
        if (!cancelled) {
          setStatus('Unavailable');
          setError(tokenData.reason || 'Real-time voice is unavailable on this server key.');
        }
        return;
      }

      const audioCtx = new AudioContext();
      await audioCtx.resume();
      const source = audioCtx.createMediaStreamSource(stream);
      const processor = audioCtx.createScriptProcessor(2048, 1, 1);

      let pending: number[] = [];
      let nextPlayTime = audioCtx.currentTime;
      const activeNodes = new Set<AudioBufferSourceNode>();

      const clearAudio = () => {
        activeNodes.forEach((n) => {
          try {
            n.stop();
          } catch {
            // stopped
          }
        });
        activeNodes.clear();
        nextPlayTime = audioCtx.currentTime;
        setStatus('Listening...');
      };
      interruptRef.current = clearAudio;

      const playChunk = (b64: string) => {
        const samples = pcm16Base64ToFloat(b64);
        const buf = audioCtx.createBuffer(1, samples.length, 24000);
        buf.getChannelData(0).set(samples);
        const node = audioCtx.createBufferSource();
        node.buffer = buf;
        node.connect(audioCtx.destination);
        const startAt =
          activeNodes.size === 0 ? audioCtx.currentTime + 0.06 : Math.max(audioCtx.currentTime, nextPlayTime);
        node.start(startAt);
        nextPlayTime = startAt + buf.duration;
        activeNodes.add(node);
        setStatus('Speaking...');
        node.onended = () => {
          activeNodes.delete(node);
          if (activeNodes.size === 0) setStatus('Listening...');
        };
      };

      const ws = new WebSocket(`${tokenData.wsEndpoint}?access_token=${encodeURIComponent(tokenData.token)}`);

      ws.onopen = () => {
        ws.send(JSON.stringify({ setup: {} }));
        setStatus('Listening...');
        source.connect(processor);
        processor.connect(audioCtx.destination);
      };

      processor.onaudioprocess = (ev) => {
        ev.outputBuffer.getChannelData(0).fill(0);
        if (ws.readyState !== WebSocket.OPEN) return;
        const ch = ev.inputBuffer.getChannelData(0);
        let sum = 0;
        for (let i = 0; i < ch.length; i++) sum += ch[i] * ch[i];
        const rms = Math.sqrt(sum / ch.length);

        setBars((prev) =>
          prev.map((_, idx) => {
            const center = 1 - Math.abs(idx - 8.5) / 9;
            return Math.min(1, Math.max(0.14, rms * 5.2 * center + 0.14));
          })
        );

        if (rms > 0.05 && activeNodes.size > 0) clearAudio();

        pending.push(...downsampleTo16k(ch, audioCtx.sampleRate));
        while (pending.length >= 1600) {
          const frame = pending.splice(0, 1600);
          ws.send(
            JSON.stringify({
              realtimeInput: {
                audio: { mimeType: 'audio/pcm;rate=16000', data: int16ToBase64(frame) },
              },
            })
          );
        }
      };

      ws.onmessage = async (ev) => {
        try {
          const raw = ev.data instanceof Blob ? await ev.data.text() : String(ev.data);
          const msg = JSON.parse(raw) as {
            serverContent?: {
              interrupted?: boolean;
              modelTurn?: { parts?: Array<{ inlineData?: { mimeType?: string; data?: string } }> };
            };
          };
          if (msg.serverContent?.interrupted) clearAudio();
          for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
            if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
              playChunk(part.inlineData.data);
            }
          }
        } catch {
          // ignore non-JSON frame
        }
      };

      ws.onerror = () => {
        setStatus('Unavailable');
        setError('Live audio connection dropped.');
      };

      ws.onclose = (ev) => {
        if (ev.code !== 1000) {
          setStatus('Unavailable');
          setError(`Live session closed (${ev.code}${ev.reason ? `: ${ev.reason}` : ''})`);
        }
      };

      cleanupRef.current = () => {
        pending = [];
        clearAudio();
        processor.disconnect();
        source.disconnect();
        stream.getTracks().forEach((t) => t.stop());
        audioCtx.close().catch(() => {});
        ws.close();
      };
    }

    startCall();
    return () => {
      cancelled = true;
      cleanupRef.current?.();
      cleanupRef.current = null;
    };
  }, [open]);

  if (!open) return null;

  function endCall() {
    cleanupRef.current?.();
    cleanupRef.current = null;
    onClose();
  }

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col justify-between p-5 text-white"
      style={{
        background:
          'radial-gradient(circle at 50% 48%, rgba(56,189,248,0.22), rgba(147,51,234,0.16) 36%, #050816 74%)',
      }}
    >
      <div className="glass-card rounded-2xl px-4 py-3 flex items-center justify-between">
        <div>
          <p className="text-base font-extrabold leading-none">
            BHASHA <span className="text-sky-400">AI</span>
          </p>
          <p className="text-[11px] opacity-75">Your Smart AI Assistant</p>
        </div>
        <span className="glass-card rounded-full px-3 py-1 text-xs font-semibold flex items-center gap-2">
          <span
            className={`w-2 h-2 rounded-full ${
              status === 'Unavailable' ? 'bg-amber-400' : 'bg-emerald-400 animate-pulse'
            }`}
          />
          {status}
        </span>
      </div>

      <div className="flex flex-col items-center gap-6">
        <div className="w-full max-w-md flex items-center justify-center gap-1.5 h-24">
          {bars.map((h, i) => (
            <span
              key={i}
              className="w-1.5 rounded-full transition-all duration-75"
              style={{
                height: `${Math.round(h * 100)}%`,
                background: i < 9 ? '#38bdf8' : '#d946ef',
              }}
            />
          ))}
        </div>

        <button
          type="button"
          onClick={() => interruptRef.current?.()}
          aria-label="Interrupt or speak"
          className="w-32 h-32 rounded-full grid place-items-center cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, #22d3ee, #6366f1 55%, #d946ef)',
            boxShadow: '0 0 48px rgba(56,189,248,0.55), 0 0 72px rgba(217,70,239,0.35)',
          }}
        >
          <span className="w-24 h-24 rounded-full bg-[#091230] grid place-items-center">
            <Mic className="w-10 h-10 text-white" />
          </span>
        </button>

        <div className="text-center space-y-1">
          <p className="text-lg font-bold">{error ? 'Live voice unavailable' : 'Speak now...'}</p>
          <p className="text-xs opacity-75">
            {error || 'Speak anytime to interrupt • Tap orb to cut audio'}
          </p>
        </div>
      </div>

      <div className="glass-card rounded-full px-5 py-3 flex items-center justify-around max-w-md w-full mx-auto">
        <button type="button" onClick={endCall} className="p-2.5 opacity-80 cursor-pointer" aria-label="Back to chat">
          <Keyboard className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={endCall}
          aria-label="End call"
          className="w-14 h-14 rounded-full grid place-items-center cursor-pointer"
          style={{
            background: 'linear-gradient(135deg, #38bdf8, #9333ea)',
            boxShadow: '0 0 24px rgba(147,51,234,0.6)',
          }}
        >
          <X className="w-6 h-6 text-white" />
        </button>
        <button type="button" onClick={endCall} className="p-2.5 opacity-55 cursor-pointer" aria-label="Close">
          <ImageIcon className="w-5 h-5" />
        </button>
        <button type="button" onClick={endCall} className="p-2.5 opacity-55 cursor-pointer" aria-label="Exit">
          <Settings className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
