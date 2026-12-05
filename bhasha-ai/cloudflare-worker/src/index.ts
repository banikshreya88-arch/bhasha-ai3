export interface Env {
  GEMINI_API_KEY: string;
  GEMINI_TEXT_MODEL?: string;
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return Response.json({ ok: true, edge: 'cloudflare-workers', hasGemini: Boolean(env.GEMINI_API_KEY) });
    }
    if (url.pathname === '/chat' && request.method === 'POST') {
      const body = (await request.json()) as { prompt?: string };
      if (!body.prompt?.trim()) {
        return Response.json({ error: 'prompt required' }, { status: 400 });
      }
      const model = env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
          model
        )}:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ contents: [{ parts: [{ text: body.prompt }] }] }),
        }
      );
      return new Response(res.body, {
        status: res.status,
        headers: { 'Content-Type': 'application/json; charset=utf-8' },
      });
    }
    return Response.json({ error: 'Not found' }, { status: 404 });
  },
};
