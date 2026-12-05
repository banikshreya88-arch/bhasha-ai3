import { BHASHA_IDENTITY, checkRateLimit, clientIp, jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

export default async function handler(req: Request): Promise<Response> {
  if (req.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405);
  if (!checkRateLimit(clientIp(req), 12, 60_000)) {
    return jsonResponse({ error: 'Too many voice session requests.' }, 429);
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return jsonResponse({ available: false, reason: 'Voice service is not configured on the server.' }, 500);
  }

  const model = process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-native-audio-preview-12-2025';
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
            systemInstruction: {
              parts: [
                {
                  text: `${BHASHA_IDENTITY} Reply in 1-2 short spoken sentences.`,
                },
              ],
            },
            generationConfig: {
              responseModalities: ['AUDIO'],
              thinkingConfig: { thinkingBudget: 0 },
            },
            realtimeInputConfig: {
              automaticActivityDetection: {
                startOfSpeechSensitivity: 'START_SENSITIVITY_HIGH',
                endOfSpeechSensitivity: 'END_SENSITIVITY_HIGH',
                prefixPaddingMs: 80,
                silenceDurationMs: 250,
              },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
        }),
      }
    );

    if (!res.ok) {
      return jsonResponse(
        {
          available: false,
          reason: `Real-time voice token rejected (${res.status}).`,
        },
        502
      );
    }

    const tokenPayload = (await res.json()) as { name?: string; token?: string };
    return jsonResponse({
      available: true,
      token: tokenPayload.name || tokenPayload.token,
      wsEndpoint:
        'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained',
    });
  } catch {
    return jsonResponse(
      {
        available: false,
        reason: 'Could not open real-time voice session.',
      },
      502
    );
  }
}

