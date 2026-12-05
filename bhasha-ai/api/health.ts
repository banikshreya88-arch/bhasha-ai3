import { jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

export default async function handler(): Promise<Response> {
  return jsonResponse({
    ok: true,
    configured: {
      gemini: Boolean(process.env.GEMINI_API_KEY),
      supabaseServer: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      tavilySearch: Boolean(process.env.TAVILY_API_KEY),
      imageFallback: Boolean(process.env.IMAGE_FALLBACK_ENDPOINT),
    },
    models: {
      text: process.env.GEMINI_TEXT_MODEL || 'gemini-3.5-flash-lite',
      vision: process.env.GEMINI_VISION_MODEL || 'gemini-3.5-flash-lite',
      image: process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-lite-image',
      live: process.env.GEMINI_LIVE_MODEL || 'gemini-2.5-flash-live',
    },
  });
}
