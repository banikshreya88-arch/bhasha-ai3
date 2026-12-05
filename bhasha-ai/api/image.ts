import { checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

async function refinePrompt(raw: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return raw;
  const model = process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite';
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `Rewrite into one vivid English image prompt (no quotes, only prompt): ${raw}`,
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return raw;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const out = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    return (out || raw).replace(/^[`"']+|[`"']+$/g, '').slice(0, 1800);
  } catch {
    return raw;
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);
  if (!checkRateLimit(clientIp(req), 15, 60_000)) {
    return jsonResponse({ error: 'Too many image requests. Wait a minute.' }, 429);
  }

  let body: { prompt?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid request.' }, 400);
  }

  const rawPrompt = (body.prompt || '').trim();
  if (!rawPrompt) return jsonResponse({ error: 'Prompt is required.' }, 400);

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (!accountId || !token) {
    return jsonResponse({ error: 'Image renderer is not configured.' }, 501);
  }

  const prompt = await refinePrompt(rawPrompt);
  const model = process.env.CF_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell';

  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${model}`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prompt, steps: 4 }),
    }
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    return jsonResponse({ error: `Image failed (${res.status}): ${detail.slice(0, 160)}` }, 502);
  }

  const parsed = (await res.json()) as { result?: { image?: string } };
  if (!parsed.result?.image) {
    return jsonResponse({ error: 'Renderer returned no image.' }, 502);
  }

  return jsonResponse({
    engine: 'BHASHA Studio',
    refinedPrompt: prompt,
    dataUrl: `data:image/jpeg;base64,${parsed.result.image}`,
  });
}
