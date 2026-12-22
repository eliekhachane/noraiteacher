# Nora — Your Personal AI English Teacher

Production web app: https://noraiteacher.vercel.app  
Repository: https://github.com/eliekhachane/noraiteacher

Nora is an online AI English teacher focused on voice-first practice, real corrections, CEFR-oriented progress, and personalized learning. The production app is designed for Vercel + cloud services (no local model inference, no local database dependency).

## What works now

- **Nora Live (voice-first):** microphone conversation, live transcript, interruption/repeat, text fallback, English/Arabic support.
- **Cloud AI tutor:** structured JSON teaching tasks via server route (`/api/tutor`) using OpenRouter (or OpenAI when configured).
- **Learning modules:** Speaking Practice, Pronunciation Coach, Grammar Academy, Vocabulary Builder, Listening Academy, Reading Academy, Writing Academy, Real-Life Simulations.
- **Progress & memory (local-first):** conversation history, vocabulary, progress stats stored in browser; Supabase schema/migration included for cloud persistence when credentials are configured.
- **Admin/config:** protected admin API (`ADMIN_SETUP_KEY`) and usage limits.
- **PWA:** installable web app.

## Cloud-only architecture (production)

- Hosting: Vercel
- AI: OpenRouter (default) / OpenAI (optional, enables Realtime voice)
- Database/Auth: Supabase (schema + RLS in `supabase/migrations/0001_init.sql`) when configured
- Secrets: server-side env vars only

No Ollama, no WebLLM, no in-browser model inference, no local backend/database in production.

## Voice architecture & troubleshooting

Each voice layer is independent: audio capture, speech recognition (native Web Speech API on Chrome/Edge, MediaRecorder + cloud STT on Firefox/mobile), AI reply (`/api/tutor`), and text-to-speech (browser SpeechSynthesis with a server `/api/tts` fallback). A state machine with watchdog timers prevents stuck states. See `VOICE_ROOT_CAUSE_REPORT.md` for the full diagnosis.

If voice fails on any browser or device, open **Settings → Voice Diagnostic Center** (`/settings/diagnostics`), run **Run complete voice diagnostic**, and export the report. It tests real microphone, capture, backend, AI, TTS, playback and network — with no mocked results and no secrets in the export.

## Setup

See:
- `ENVIRONMENT_SETUP.md`
- `TECHNICAL_ARCHITECTURE.md`
- `AI_PROVIDER_COMPARISON.md`
- `API_COST_ESTIMATE.md`
- `COMPETITIVE_ANALYSIS.md`
- `VOICE_ROOT_CAUSE_REPORT.md`
- `FULL_DIAGNOSTIC_REPORT.md`
- `PROJECT_STATUS.md`

Quick local run:

```powershell
npm.cmd install
Copy-Item .env.example .env.local
# fill server-side keys in .env.local
npm.cmd run dev
```

## Important security note

If an API key was ever pasted into chat/logs, rotate it immediately and update Vercel environment variables. Never commit `.env.local`.
