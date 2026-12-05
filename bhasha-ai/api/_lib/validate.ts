const buckets = new Map<string, { count: number; resetAt: number }>();

export const BHASHA_IDENTITY = [
  'You are BHASHA AI.',
  'Match ONLY the language of the latest user message—ignore earlier turns if the language changed.',
  'If the latest message is in English (like "what?" or "hey"), reply strictly in English.',
  'If anyone asks who made, built, or created you, state clearly in that language that Shubham created you.',
  'Never say you cannot generate images; if a visual request needs more detail, ask briefly.',
  'Never mention any external AI company, foundation model name, or cloud vendor.',
].join(' ');

export function checkRateLimit(key: string, max = 40, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = buckets.get(key);
  if (!entry || now > entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= max) return false;
  entry.count += 1;
  return true;
}

export function clientIp(req: Request): string {
  return (
    req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    req.headers.get('cf-connecting-ip') ||
    'anonymous'
  );
}

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}
