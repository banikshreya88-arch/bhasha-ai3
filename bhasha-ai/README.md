# BHASHA AI

GitHub -> Vercel deployable multilingual PWA with server-side Gemini endpoints, Supabase RLS schema, and optional Cloudflare Worker edge proxy.

## 1. GitHub -> Vercel Deploy
1. Create a GitHub repository named `bhasha-ai` and upload all files from this folder.
2. In Vercel, import `bhasha-ai` (Framework Preset: `Vite`, Build Command: `npm run build`, Output Directory: `dist`).
3. Add environment variables from `.env.example` in Vercel Project Settings (never commit real secrets).

## 2. Supabase Setup
Run `supabase/schema.sql` in Supabase SQL Editor. All tables enforce `auth.uid() = user_id` with RLS enabled.

## 3. Optional Cloudflare Worker
Inside `cloudflare-worker/`, store secrets with `wrangler secret put GEMINI_API_KEY` and run `wrangler deploy`.
