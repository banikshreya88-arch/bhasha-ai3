import { checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

interface AttachmentInput {
  mimeType: string;
  base64: string;
  name?: string;
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentInput[];
}

const MODE_PROMPTS: Record<string, string> = {
  chat: 'Be helpful, clear, and natural in Bengali, English, or whichever language the user writes.',
  code: 'Act as a senior software engineer. Give runnable, minimal code and call out edge cases.',
  study: 'Teach step by step, check understanding, and give one short practice question.',
  math: 'Show each algebraic or logical step cleanly and verify the final answer.',
  translate: 'Preserve tone, idioms, and register. Provide one natural translation.',
  summarize: 'Extract key decisions, facts, and open questions without filler.',
  document: 'Ground answers strictly in the attached image, PDF, or text; flag missing parts.',
  research: 'Separate verified facts from assumptions. Note when live web search is unavailable.',
};

async function runOptionalWebSearch(query: string): Promise<string> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey || !query.trim()) return '';
  try {
    const res = await fetch('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: apiKey, query, max_results: 4 }),
    });
    if (!res.ok) return '';
    const data = (await res.json()) as { results?: Array<{ title: string; url: string; content: string }> };
    if (!data.results?.length) return '';
    return data.results
      .map((r, idx) => `[${idx + 1}] ${r.title} (${r.url}): ${r.content.slice(0, 320)}`)
      .join('\n');
  } catch {
    return '';
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  if (!checkRateLimit(clientIp(req), 45, 60_000)) {
    return jsonResponse({ error: 'Rate limit exceeded. Try again shortly.' }, 429);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse({ error: 'GEMINI_API_KEY is missing on the server.' }, 500);
  }

  let body: {
    messages?: IncomingMessage[];
    mode?: string;
    memories?: string[];
    useWebSearch?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  const messages = body.messages ?? [];
  if (!messages.length) {
    return jsonResponse({ error: 'At least one message is required.' }, 400);
  }

  const mode = body.mode && MODE_PROMPTS[body.mode] ? body.mode : 'chat';
  const hasMedia = messages.some((m) => (m.attachments?.length ?? 0) > 0);
  const model = hasMedia
    ? process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite'
    : process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';

  let searchContext = '';
  if (body.useWebSearch || mode === 'research') {
    const lastUser = [...messages].reverse().find((m) => m.role === 'user')?.content || '';
    searchContext = await runOptionalWebSearch(lastUser);
  }

  const memoryBlock =
    body.memories && body.memories.length > 0
      ? `\nUser-approved memories:\n${body.memories.map((m) => `- ${m}`).join('\n')}`
      : '';

  const searchBlock = searchContext
    ? `\nLive web search snippets (cite URLs):\n${searchContext}`
    : body.useWebSearch || mode === 'research'
      ? '\nNote: No live search provider is configured on this server; do not claim live browsing.'
      : '';

  const systemText = `You are BHASHA AI, a fast multilingual assistant.\n${MODE_PROMPTS[mode]}${memoryBlock}${searchBlock}`;

  const contents = messages.slice(-24).map((m) => {
    const parts: Array<Record<string, unknown>> = [];
    if (m.content?.trim()) parts.push({ text: m.content });
    for (const att of m.attachments ?? []) {
      if (att.base64 && att.mimeType) {
        parts.push({ inlineData: { mimeType: att.mimeType, data: att.base64 } });
      }
    }
    return {
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: parts.length ? parts : [{ text: ' ' }],
    };
  });

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(apiKey)}`;

  const upstream = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemText }] },
      contents,
    }),
  });

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    return jsonResponse(
      { error: `Gemini request failed (${upstream.status}).`, detail: detail.slice(0, 400) },
      upstream.status || 502
    );
  }

  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const stream = new ReadableStream({
    async start(controller) {
      const reader = upstream.body!.getReader();
      let buffer = '';
      try {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() ?? '';
          for (const line of lines) {
            if (!line.startsWith('data:')) continue;
            const raw = line.slice(5).trim();
            if (!raw || raw === '[DONE]') continue;
            try {
              const parsed = JSON.parse(raw) as {
                candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
              };
              const chunk = parsed.candidates?.[0]?.content?.parts
                ?.map((p) => p.text ?? '')
                .join('');
              if (chunk) {
                controller.enqueue(encoder.encode(`data: ${JSON.stringify({ text: chunk })}\n\n`));
              }
            } catch {
              // ignore malformed SSE fragment
            }
          }
        }
        controller.enqueue(encoder.encode('data: [DONE]\n\n'));
      } finally {
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'X-Model-Used': model,
    },
  });
}
