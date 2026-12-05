import { jsonResponse } from './_lib/validate';

export const config = { runtime: 'edge' };

export default async function handler(): Promise<Response> {
  return jsonResponse({
    ok: true,
    configured: {
      chatEngine: Boolean(process.env.GEMINI_API_KEY),
      cloudSync: Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY),
      webSearch: Boolean(process.env.TAVILY_API_KEY),
      imageRenderer: Boolean(
        process.env.IMAGE_PROVIDER_ENDPOINT ||
          (process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_API_TOKEN)
      ),
    },
    engines: {
      chat: 'BHASHA Core',
      vision: 'BHASHA Vision',
      image: 'BHASHA Studio',
      voice: 'BHASHA Live',
    },
  });
}
