# Nora — Technical Architecture

## Stack

- **Framework:** Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS 4
- **Hosting:** Vercel (Node.js route handlers, no persistent server required)
- **Database:** Supabase / PostgreSQL (schema + RLS in `supabase/migrations/0001_init.sql`)
- **Authentication:** Supabase Auth (`@supabase/ssr`), magic-link callback at `/auth/callback`
- **AI:** OpenRouter chat completions via server route `/api/tutor` (strict JSON schema output)
- **Voice:** browser microphone capture, server transcription (OpenRouter STT) where credited, browser speech synthesis for playback, Web Speech API where supported
- **Client storage:** localStorage for offline/guest cache; Supabase for authenticated cloud persistence when configured

## Data flow

```
Browser
  ├─ UI (React) -> /api/tutor {task, profile, input} -> OpenRouter chat completions
  ├─ Voice -> getUserMedia + MediaRecorder -> /api/transcribe -> OpenRouter STT
  ├─ Playback -> speechSynthesis (or cloud TTS provider when configured)
  └─ Learning data -> localStorage (guest) / Supabase (authenticated)

Server (Vercel route handlers, secrets never leave the server)
  /api/tutor          structured teaching outputs (correct, vocabulary, chat, assess, ...)
  /api/transcribe     speech-to-text proxy (OpenRouter)
  /api/realtime/session  OpenAI Realtime WebRTC session (only when OPENAI_API_KEY set)
  /api/admin          protected stats (ADMIN_SETUP_KEY)
  /api/health         non-secret configuration status
```

## Cloud-only guarantee

Production environment uses `AI_PROVIDER=openrouter`. Local-only providers (Ollama, WebLLM, in-browser Whisper) are disabled in production and are not part of the deployment path. There is no filesystem persistence; all durable data lives in Supabase when configured.

## Provider abstraction

`src/lib/config.ts` resolves the active provider from `AI_PROVIDER`. Tutor calls go through `src/lib/tutor-client.ts`; swapping providers requires changing one server route, not the UI.

## Security

- API keys are read from server-only environment variables; `.env.local` is gitignored.
- Supabase tables use RLS policies keyed to `auth.uid()`.
- Admin endpoints require `ADMIN_SETUP_KEY`.
- Daily usage limits are configurable and enforced from `usage_records`.
- User input is validated and bounded in route handlers.

## Limits

- Vercel Functions have execution time limits; long audio is capped and transcription requests are bounded.
- No local filesystem writes in production.
