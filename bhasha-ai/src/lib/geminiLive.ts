import { apiUrl } from './supabase';

export interface LiveSessionHandle {
  stop: () => void;
  sendText: (text: string) => void;
}

export async function connectGeminiLive(callbacks: {
  onStatus: (status: string) => void;
  onTranscript: (speaker: 'user' | 'assistant', text: string) => void;
  onError: (msg: string) => void;
}): Promise<LiveSessionHandle | null> {
  callbacks.onStatus('token');
  const res = await fetch(apiUrl('/api/live-token'), { method: 'POST' });
  const data = (await res.json().catch(() => ({}))) as {
    available?: boolean;
    token?: string;
    wsEndpoint?: string;
    reason?: string;
  };

  if (!res.ok || !data.available || !data.token || !data.wsEndpoint) {
    callbacks.onError(data.reason || 'Gemini Live API চালু নেই—Fallback Mode ব্যবহার করুন।');
    return null;
  }

  const ws = new WebSocket(`${data.wsEndpoint}?access_token=${encodeURIComponent(data.token)}`);
  ws.onopen = () => callbacks.onStatus('connected');
  ws.onerror = () => callbacks.onError('Gemini Live WebSocket সংযোগ ব্যর্থ হয়েছে।');
  ws.onclose = () => callbacks.onStatus('closed');
  ws.onmessage = (event) => {
    try {
      const msg = JSON.parse(String(event.data)) as {
        serverContent?: {
          outputTranscription?: { text?: string };
          modelTurn?: { parts?: Array<{ text?: string }> };
        };
      };
      const out =
        msg.serverContent?.outputTranscription?.text ||
        msg.serverContent?.modelTurn?.parts?.map((p) => p.text ?? '').join('');
      if (out) callbacks.onTranscript('assistant', out);
    } catch {
      // binary or non-JSON frame
    }
  };

  return {
    stop: () => ws.close(),
    sendText: (text: string) => {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(
          JSON.stringify({
            clientContent: { turns: [{ role: 'user', parts: [{ text }] }], turnComplete: true },
          })
        );
        callbacks.onTranscript('user', text);
      }
    },
  };
}
