import { checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed' }, 405);
  if (!checkRateLimit(clientIp(req), 15, 60_000)) {
    return jsonResponse({ error: 'Image rate limit reached. Wait a minute.' }, 429);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  let body: { prompt?: string; aspectRatio?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON payload.' }, 400);
  }

  const prompt = (body.prompt || '').trim();
  const aspectRatio = body.aspectRatio || '1:1';
  if (!prompt) return jsonResponse({ error: 'Prompt is required.' }, 400);

  if (apiKey) {
    const model = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-lite-image';
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model
    )}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: `${prompt} (aspect ratio ${aspectRatio})` }] }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
          imageConfig: { aspectRatio },
        },
      }),
    });

    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ inlineData?: { mimeType: string; data: string } }> };
        }>;
      };
      const img = data.candidates?.[0]?.content?.parts?.find((p) => p.inlineData?.data)?.inlineData;
      if (img) {
        return jsonResponse({
          provider: 'gemini',
          model,
          dataUrl: `data:${img.mimeType || 'image/png'};base64,${img.data}`,
        });
      }
    } else if (!process.env.IMAGE_FALLBACK_ENDPOINT) {
      const detail = await res.text().catch(() => '');
      return jsonResponse(
        {
          error:
            'Configured Gemini key or tier did not return an image. Verify billing/model access or set IMAGE_FALLBACK_ENDPOINT.',
          model,
          status: res.status,
          detail: detail.slice(0, 350),
        },
        502
      );
    }
  }

  const fallbackUrl = process.env.IMAGE_FALLBACK_ENDPOINT;
  if (fallbackUrl) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.IMAGE_FALLBACK_API_KEY) {
      headers.Authorization = `Bearer ${process.env.IMAGE_FALLBACK_API_KEY}`;
    }
    const fbRes = await fetch(fallbackUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt, aspectRatio }),
    });
    if (fbRes.ok) {
      const fbData = await fbRes.json();
      return jsonResponse({ provider: 'fallback', ...fbData });
    }
  }

  return jsonResponse(
    {
      error:
        'Image generation is unavailable: set GEMINI_API_KEY with an image-capable model or configure IMAGE_FALLBACK_ENDPOINT.',
    },
    501
  );
}
