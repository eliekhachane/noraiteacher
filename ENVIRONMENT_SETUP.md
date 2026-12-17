# Nora — Environment & Deployment Setup

Copy `.env.example` to `.env.local` for development. In production, add the same variables in Vercel → Project Settings → Environment Variables. Never commit `.env.local` or paste keys into documentation.

## Required for the deployed app

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | Public URL (e.g. `https://noraiteacher.vercel.app`) |
| `AI_PROVIDER` | `openrouter` (production), `openai` (optional Realtime) |
| `OPENROUTER_API_KEY` | Server-side OpenRouter key for all tutor tasks |
| `OPENROUTER_MODEL` | Default `openai/gpt-4o-mini` |
| `ADMIN_SETUP_KEY` | Protects `/api/admin` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase browser key |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key; bypasses RLS, never exposed |

## Optional

| Variable | Purpose |
| --- | --- |
| `OPENAI_API_KEY` | Enables OpenAI Realtime WebRTC voice and Responses tutor |
| `OPENAI_VOICE_MODE` | `realtime` or `live` |
| `OPENAI_REALTIME_MODEL` / `OPENAI_LIVE_MODEL` | Realtime model IDs |
| `OPENAI_VOICE` | Output voice |
| `DAILY_VOICE_SESSION_LIMIT` | Default 20 |
| `DAILY_TEXT_REQUEST_LIMIT` | Default 200 |

## Supabase activation

1. Create a hosted Supabase project.
2. Run `supabase/migrations/0001_init.sql` in its SQL editor.
3. Add the three Supabase variables above to Vercel (Production and Preview).
4. Add `https://noraiteacher.vercel.app/auth/callback` to Supabase redirect URLs.
5. Redeploy. Authenticated users then persist profile, conversations, vocabulary and progress in Postgres with RLS.

## Voice notes

- OpenRouter audio endpoints require at least **$0.50** account credit. Add credit in OpenRouter settings to enable cloud STT/TTS.
- Browser SpeechRecognition works in Chrome/Edge as an additional path.
- Typed chat is always available as a fallback.

## Deployment commands (local)

```powershell
npm.cmd install
npm.cmd run typecheck
npm.cmd run build
npx vercel deploy --prod --yes
```

Git pushes to `main` trigger automatic Vercel deployment.
