# Lingua OS — AI English Teacher

**Live:** <https://noraiteacher.vercel.app> · **Repository:** <https://github.com/eliekhachane/noraiteacher>

A real, working AI-powered English teacher built as a single Next.js application. It runs locally on Windows at `http://localhost:3000` and deploys to Vercel. Voice conversation uses the OpenAI Realtime API over **WebRTC**, with your permanent API key kept entirely on the server.

> **Priority status:** Phase 1 (local foundation) and Phase 2 (real-time voice conversation) are implemented and build-verified. Phases 3–5 are implemented as functional text-AI features. Phase 6 (deployment) is prepared but requires your GitHub/Vercel accounts. See [docs/ROADMAP.md](docs/ROADMAP.md).

## What works right now

| Feature | Without credentials | With `OPENAI_API_KEY` |
| --- | --- | --- |
| Dashboard, navigation, themes, responsive UI | ✅ | ✅ |
| Local offline profile, vocabulary, history, progress | ✅ | ✅ |
| Grammar correction, vocabulary lookup, chat, CEFR assessment | clear setup message | ✅ real AI |
| **Real-time voice conversation (WebRTC)** | clear setup message | ✅ real AI |
| Arabic speech + Arabic explanations | — | ✅ |
| Interruption, repeat, speed, transcription | — | ✅ |
| Supabase auth, RLS, cloud persistence | guest/local mode | ✅ when Supabase configured |

## Quick start (Windows)

```powershell
cd C:\Users\elie\ai-english-teacher
npm.cmd install
copy .env.example .env.local    # then edit .env.local
npm.cmd run dev
```

Open <http://localhost:3000>. See [docs/SETUP.md](docs/SETUP.md) for the full Windows guide (including the PowerShell execution-policy note — use `npm.cmd`, not `npm.ps1`).

Commands:

```powershell
npm.cmd install      # install dependencies
npm.cmd run dev      # local development at http://localhost:3000
npm.cmd run build    # production build
npm.cmd run start    # serve the production build
npm.cmd run typecheck
```

## OpenRouter option (recommended for the hosted app)

Set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, and `OPENROUTER_MODEL=openai/gpt-4o-mini`. All tutor tasks run through OpenRouter's OpenAI-compatible API. Voice uses microphone recording + an in-browser Whisper model for transcription, then the tutor for the reply, so it works in Chrome, Firefox and mobile browsers without WebGPU or audio credits. The key is server-side only.

## No-key options

Two real AI paths work without an OpenAI key:

- **In-browser AI (`AI_PROVIDER=browser`, used by the hosted app):** WebLLM runs an open model (Qwen2.5-0.5B) in Chrome/Edge with WebGPU. Nothing is sent to an AI server. The model downloads once and is cached. If WebGPU is unavailable, the app falls back to the personal key in Settings or shows a clear message.
- **Local Ollama (`AI_PROVIDER=auto` and no key, used locally):** see below.

## Run without a cloud key (local AI)

With `AI_PROVIDER=auto` and no `OPENAI_API_KEY`, the app automatically uses a real local AI path:

- Text features: Ollama via `/api/tutor`
- Voice: browser speech recognition + local AI replies + browser speech synthesis (Chrome/Edge)

Install once:

```powershell
winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements
ollama pull qwen2.5:1.5b
```

Then restart `npm.cmd run dev`. `/api/health` will report `"provider": "ollama"`. This is genuine local AI, not simulated responses. On Vercel, `AI_PROVIDER=openai` is set explicitly because serverless functions cannot reach your local Ollama.

## Configure credentials

1. Copy `.env.example` → `.env.local`.
2. Set `OPENAI_API_KEY` (a standard OpenAI project key with Realtime + Responses API access).
3. Optionally set Supabase URL/keys and `ADMIN_SETUP_KEY`.
4. Restart `npm.cmd run dev`.

Full guide: [docs/AI_CONFIG.md](docs/AI_CONFIG.md). Never commit `.env.local`; it is gitignored.

## Architecture

```
Browser (React client)
  ├── getUserMedia + RTCPeerConnection + DataChannel "oai-events"
  ├── POST /api/realtime/session  { sdp, profile }        <- SDP offer only
  └── receives SDP answer -> WebRTC audio + JSON events

Server (Next.js route handlers, all secrets server-side)
  ├── /api/realtime/session  -> OpenAI /v1/realtime/calls (unified WebRTC)
  │                          or /v1/live/sessions when OPENAI_VOICE_MODE=live
  ├── /api/tutor             -> OpenAI Responses API (JSON schema output)
  ├── /api/admin             -> protected stats (ADMIN_SETUP_KEY)
  └── /api/health            -> configuration status (no secrets)

Data
  ├── Browser localStorage: full offline profile, vocabulary, history, progress
  └── Supabase/PostgreSQL: profiles, conversations, transcript_messages,
      vocabulary, progress_snapshots, usage_records (all with RLS)
```

The AI, speech and voice-provider layers are separated: change `OPENAI_VOICE_MODE` / models in env, or replace the route implementation, without touching the UI.

## Pages

`/dashboard` · `/speak` · `/practice` · `/grammar` · `/vocabulary` · `/pronunciation` · `/listening` · `/progress` · `/history` · `/settings` · `/admin`

## Documentation

- [docs/SETUP.md](docs/SETUP.md) — Windows local setup, Docker/Supabase local, env
- [docs/AI_CONFIG.md](docs/AI_CONFIG.md) — OpenAI Realtime, models, voices, security, cost
- [docs/VERCEL.md](docs/VERCEL.md) — GitHub + Vercel production deployment
- [docs/TESTING.md](docs/TESTING.md) — testing report and manual voice checklist
- [docs/ANDROID_PWA.md](docs/ANDROID_PWA.md) — PWA and Android preparation
- [docs/ROADMAP.md](docs/ROADMAP.md) — implementation order and status
- `supabase/migrations/0001_init.sql` — database migrations with RLS

## Security notes

- Permanent API keys are never sent to the browser and are never committed.
- `/api/realtime/session` accepts only an SDP offer and safe profile fields; the teacher prompt is built on the server.
- All Supabase tables use Row Level Security with `auth.uid()` ownership policies.
- `/api/admin` requires `ADMIN_SETUP_KEY`; `/api/admin` never returns secrets.
- Rate limits are configurable per day and enforced from `usage_records` for signed-in users.
