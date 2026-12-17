# Nora — Project Status

_Last updated: 2026-12-17_

## Deployment

- Production: https://noraiteacher.vercel.app
- GitHub: https://github.com/eliekhachane/noraiteacher
- Vercel project: `eliekhachanes-projects/noraiteacher`, auto-deploy on push to `main`
- Latest production check: `/`, `/speak`, `/grammar` return 200; `/api/health` reports `provider: openrouter`

## Completed

- Next.js 16 App Router + TypeScript + Tailwind 4, responsive light/dark UI
- Server-side AI integration with OpenRouter (`/api/tutor`), structured JSON output for 7 teaching tasks
- Voice room with microphone recording, transcription, spoken reply, live transcript, interruption, repeat, language toggle
- Grammar correction, bilingual vocabulary with spaced repetition, pronunciation drills, listening exercises, CEFR assessment, automatic vocabulary capture
- Conversation history, progress dashboard, settings, admin dashboard, PWA
- Supabase PostgreSQL schema with RLS and auth callback (code + migration ready)
- Usage/rate-limit configuration, server-only secrets, no secrets in Git

## In progress / changed by the new master specification

- Rebrand from "Lingua OS" to **Nora** and expand navigation to the 12 required sections
- Add Reading Academy, Writing Academy, Speaking Academy, Real-Life Simulations
- Cloud-only speech: remove local/in-browser inference from the production path
- Persistent cloud memory (Supabase) — implementation ready, credentials not yet supplied
- Gamification (XP, badges) and richer dashboard metrics

## Known limitations (blocked on credentials, not code)

- **Supabase is not configured** (`NEXT_PUBLIC_SUPABASE_URL`, anon key, service role key are empty). The app therefore uses browser-local storage for history and progress. Structured tables and RLS policies already exist in `supabase/migrations/0001_init.sql`.
- **OpenAI key is not configured**, so OpenAI Realtime (lowest-latency voice) is unavailable.
- **OpenRouter audio requires at least $0.50 account credit**. The configured key can run text models but returns HTTP 402 for `/audio/transcriptions` and audio-capable chat models. Cloud STT/TTS therefore needs a credited OpenRouter account or another provider key.
- Browser SpeechRecognition is used where available (Chrome/Edge); Firefox and mobile need the cloud STT path above or typed input.

## Outstanding problems

1. Obtain Supabase project credentials and run the migration to activate cloud persistence and RLS.
2. Add credits or a second STT/TTS provider key to enable reliable cloud voice on all browsers.
3. Complete the six-academy content library and simulation content authoring.
4. Extend automated tests to cover auth, RLS, and multi-browser speech.

## Out of scope by explicit instruction

- Ollama, WebLLM, and any local/in-browser model inference in production.
- Locally hosted backend or local database dependency in production.
