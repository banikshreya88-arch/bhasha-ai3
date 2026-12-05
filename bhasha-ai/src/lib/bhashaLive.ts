import { apiUrl } from './cloudClient';

export interface LiveSessionHandle {
  stop: () => void;
  interrupt: () => void;
}

function floatToPcm16Base64(input: Float32Array, inputRate: number, targetRate = 16000): string {
  const ratio = inputRate / targetRate;
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const pcm = new Int16Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const sample = Math.max(-1, Math.min(1, input[Math.floor(i * ratio)] || 0));
    pcm[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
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
  for (let i = 0; i < out.length; i++) {
    out[i] = view.getInt16(i * 2, true) / 0x8000;
  }
  return out;
}

export async function connectBhashaLive(callbacks: {
  onStatus: (status: string) => void;
  onTranscript: (speaker: 'You' | 'BHASHA AI', text: string) => void;
  onError: (msg: string) => void;
}): Promise<LiveSessionHandle | null> {
  if (!navigator.mediaDevices?.getUserMedia) {
    callbacks.onError('Microphone access requires HTTPS and a modern browser.');
    return null;
  }

  callbacks.onStatus('requesting mic');
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
    });
  } catch {
    callbacks.onError('Microphone permission was denied. Allow mic access and retry.');
    return null;
  }

  callbacks.onStatus('connecting');
  const res = await fetch(apiUrl('/api/live-token'), { method: 'POST' });
  const data = (await res.json().catch(() => ({}))) as {
    available?: boolean;
    token?: string;
    wsEndpoint?: string;
    reason?: string;
  };

  if (!res.ok || !data.available || !data.token || !data.wsEndpoint) {
    stream.getTracks().forEach((t) => t.stop());
    callbacks.onError(data.reason || 'Real-time voice channel is unavailable.');
    return null;
  }

  const audioCtx = new AudioContext();
  await audioCtx.resume();
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(2048, 1, 1);

  let nextPlayTime = audioCtx.currentTime;
  const activeSources = new Set<AudioBufferSourceNode>();

  function clearPlayback() {
    activeSources.forEach((node) => {
      try {
        node.stop();
      } catch {
        // already stopped
      }
    });
    activeSources.clear();
    nextPlayTime = audioCtx.currentTime;
  }

  function playPcm(b64: string) {
    const samples = pcm16Base64ToFloat(b64);
    const buffer = audioCtx.createBuffer(1, samples.length, 24000);
    buffer.getChannelData(0).set(samples);
    const node = audioCtx.createBufferSource();
    node.buffer = buffer;
    node.connect(audioCtx.destination);
    const startAt = Math.max(audioCtx.currentTime, nextPlayTime);
    node.start(startAt);
    nextPlayTime = startAt + buffer.duration;
    activeSources.add(node);
    node.onended = () => activeSources.delete(node);
  }

  const ws = new WebSocket(`${data.wsEndpoint}?access_token=${encodeURIComponent(data.token)}`);

  ws.onopen = () => {
    callbacks.onStatus('live');
    source.connect(processor);
    processor.connect(audioCtx.destination);
  };

  processor.onaudioprocess = (ev) => {
    if (ws.readyState !== WebSocket.OPEN) return;
    const channel = ev.inputBuffer.getChannelData(0);
    let energy = 0;
    for (let i = 0; i < channel.length; i++) energy += channel[i] * channel[i];
    const rms = Math.sqrt(energy / channel.length);
    if (rms > 0.045 && activeSources.size > 0) {
      clearPlayback();
    }
    const b64 = floatToPcm16Base64(channel, audioCtx.sampleRate, 16000);
    ws.send(
      JSON.stringify({
        realtimeInput: {
          mediaChunks: [{ mimeType: 'audio/pcm;rate=16000', data: b64 }],
        },
      })
    );
  };

  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data)) as {
        serverContent?: {
          interrupted?: boolean;
          inputTranscription?: { text?: string };
          outputTranscription?: { text?: string };
          modelTurn?: { parts?: Array<{ text?: string; inlineData?: { mimeType?: string; data?: string } }> };
        };
      };
      if (msg.serverContent?.interrupted) {
        clearPlayback();
      }
      if (msg.serverContent?.inputTranscription?.text) {
        callbacks.onTranscript('You', msg.serverContent.inputTranscription.text);
      }
      if (msg.serverContent?.outputTranscription?.text) {
        callbacks.onTranscript('BHASHA AI', msg.serverContent.outputTranscription.text);
      }
      for (const part of msg.serverContent?.modelTurn?.parts ?? []) {
        if (part.inlineData?.data && part.inlineData.mimeType?.startsWith('audio/')) {
          playPcm(part.inlineData.data);
        }
      }
    } catch {
      // ignore non-JSON frame
    }
  };

  ws.onerror = () => callbacks.onError('Real-time voice connection dropped.');
  ws.onclose = () => callbacks.onStatus('idle');

  return {
    interrupt: clearPlayback,
    stop: () => {
      clearPlayback();
      processor.disconnect();
      source.disconnect();
      stream.getTracks().forEach((t) => t.stop());
      audioCtx.close().catch(() => {});
      ws.close();
      callbacks.onStatus('idle');
    },
  };
}
