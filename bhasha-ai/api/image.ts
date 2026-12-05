import { checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

const DIMENSIONS: Record<string, { width: number; height: number }> = {
  '1:1': { width: 1024, height: 1024 },
  '16:9': { width: 1280, height: 720 },
  '9:16': { width: 720, height: 1280 },
  '4:3': { width: 1024, height: 768 },
  '3:4': { width: 768, height: 1024 },
};

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function refineVisualPrompt(userPrompt: string, aspectRatio: string): Promise<string> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return userPrompt;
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
                  text: [
                    'Rewrite this image request (any language) into one vivid English prompt for an image renderer.',
                    `Target framing: ${aspectRatio}.`,
                    'Include subject, setting, lighting, composition, and style. Output only the prompt.',
                    `Request: ${userPrompt}`,
                  ].join('\n'),
                },
              ],
            },
          ],
        }),
      }
    );
    if (!res.ok) return userPrompt;
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const refined = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('').trim();
    return (refined || userPrompt).replace(/^[`"']+|[`"']+$/g, '').trim();
  } catch {
    return userPrompt;
  }
}

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);
  if (!checkRateLimit(clientIp(req), 15, 60_000)) {
    return jsonResponse({ error: 'Image rate limit reached. Wait a minute.' }, 429);
  }

  let body: { prompt?: string; aspectRatio?: string };
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid request payload.' }, 400);
  }

  const rawPrompt = (body.prompt || '').trim();
  const aspectRatio = body.aspectRatio && DIMENSIONS[body.aspectRatio] ? body.aspectRatio : '1:1';
  if (!rawPrompt) return jsonResponse({ error: 'Prompt is required.' }, 400);

  // Step 1: Understand & expand prompt with text AI
  const refinedPrompt = await refineVisualPrompt(rawPrompt, aspectRatio);
  const dims = DIMENSIONS[aspectRatio];

  // Step 2A: Custom image renderer endpoint if configured
  const customEndpoint = process.env.IMAGE_PROVIDER_ENDPOINT;
  if (customEndpoint) {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (process.env.IMAGE_PROVIDER_API_KEY) {
      headers.Authorization = `Bearer ${process.env.IMAGE_PROVIDER_API_KEY}`;
    }
    const res = await fetch(customEndpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify({ prompt: refinedPrompt, aspectRatio, ...dims }),
    });
    if (res.ok) {
      const ct = res.headers.get('content-type') || '';
      if (ct.startsWith('image/')) {
        const bytes = new Uint8Array(await res.arrayBuffer());
        return jsonResponse({
          engine: 'BHASHA Studio',
          refinedPrompt,
          dataUrl: `data:${ct};base64,${bytesToBase64(bytes)}`,
        });
      }
      const data = (await res.json()) as { dataUrl?: string; base64?: string; image?: string };
      const dataUrl =
        data.dataUrl ||
        (data.base64 ? `data:image/png;base64,${data.base64}` : undefined) ||
        (data.image ? `data:image/png;base64,${data.image}` : undefined);
      if (dataUrl) {
        return jsonResponse({ engine: 'BHASHA Studio', refinedPrompt, dataUrl });
      }
    }
    return jsonResponse({ error: `Image renderer failed (${res.status}).` }, 502);
  }

  // Step 2B: Worker AI image renderer using account + token env vars
  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID;
  const token = process.env.CLOUDFLARE_API_TOKEN;
  if (accountId && token) {
    const cfModel = process.env.CF_IMAGE_MODEL || '@cf/black-forest-labs/flux-1-schnell';
    const res = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/ai/run/${cfModel}`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          prompt: refinedPrompt,
          width: dims.width,
          height: dims.height,
        }),
      }
    );

    if (!res.ok) {
      return jsonResponse(
        {
          error: `Image renderer rejected the request (${res.status}). Check token permissions for image rendering.`,
        },
        502
      );
    }

    const ct = res.headers.get('content-type') || '';
    if (ct.startsWith('image/')) {
      const bytes = new Uint8Array(await res.arrayBuffer());
      return jsonResponse({
        engine: 'BHASHA Studio',
        refinedPrompt,
        dataUrl: `data:${ct};base64,${bytesToBase64(bytes)}`,
      });
    }

    const parsed = (await res.json()) as { result?: { image?: string } };
    if (parsed.result?.image) {
      return jsonResponse({
        engine: 'BHASHA Studio',
        refinedPrompt,
        dataUrl: `data:image/jpeg;base64,${parsed.result.image}`,
      });
    }
  }

  return jsonResponse(
    {
      error:
        'Image renderer is not configured yet. Add CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (or IMAGE_PROVIDER_ENDPOINT) in server settings.',
    },
    501
  );
}
