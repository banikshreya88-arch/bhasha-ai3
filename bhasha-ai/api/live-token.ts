import { checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  if (!checkRateLimit(clientIp(req), 12, 60_000)) {
    return jsonResponse({ error: 'Too many voice session requests.' }, 429);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse({ available: false, reason: 'GEMINI_API_KEY is not configured.' }, 500);
  }

  const model = process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-live';
  const expireTime = new Date(Date.now() + 20 * 60_000).toISOString();
  const newSessionExpireTime = new Date(Date.now() + 90_000).toISOString();

  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/auth_tokens?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uses: 1,
          expireTime,
          newSessionExpireTime,
          bidiGenerateContentSetup: {
            model: `models/${model}`,
            generationConfig: { responseModalities: ['AUDIO'] },
          },
        }),
      }
    );

    if (!res.ok) {
      const detail = await res.text().catch(() => '');
      return jsonResponse(
        {
          available: false,
          model,
          reason:
            'Gemini Live ephemeral token was rejected for this key/tier. Switch to Browser Fallback Mode.',
          detail: detail.slice(0, 300),
        },
        502
      );
    }

    const tokenPayload = (await res.json()) as { name?: string; token?: string };
    return jsonResponse({
      available: true,
      model,
      token: tokenPayload.name || tokenPayload.token,
      wsEndpoint:
        'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained',
    });
  } catch {
    return jsonResponse(
      {
        available: false,
        model,
        reason: 'Could not reach Gemini Live provisioning endpoint.',
      },
      502
    );
  }
}
