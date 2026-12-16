# Local setup (Windows)

## 1. Verify your environment

Your machine currently has Node **v26.14.0** and npm **11.21.3**. In PowerShell, `npm.ps1` is blocked by the execution policy, so use `npm.cmd` (or `npx.cmd`) throughout this guide.

```powershell
node --version
npm.cmd --version
```

Git and Docker were **not** on `PATH` when this project was created. If you want Git/Vercel or Supabase Local, install:

- Git for Windows: <https://git-scm.com/download/win>
- Docker Desktop: <https://www.docker.com/products/docker-desktop/> (required only for Supabase Local)

## 2. Install and run

```powershell
cd C:\Users\elie\ai-english-teacher
npm.cmd install
copy .env.example .env.local
npm.cmd run dev
```

Open <http://localhost:3000>. On first visit you will see a short onboarding screen (name, CEFR level, correction mode, goals). After saving, the app opens the voice room.

## 3. Environment file

Edit `.env.local`:

```dotenv
NEXT_PUBLIC_APP_URL=http://localhost:3000
ADMIN_SETUP_KEY=<a-long-random-string>
OPENAI_API_KEY=sk-...              # required for voice + AI text features
OPENAI_VOICE_MODE=realtime         # or: live
OPENAI_REALTIME_MODEL=gpt-realtime-2.1
OPENAI_VOICE=marin
OPENAI_TEXT_MODEL=gpt-4.1-mini
OPENAI_TRANSCRIBE_MODEL=gpt-4o-mini-transcribe
```

Restart the dev server after changing env vars.

## 4. Database

### Local AI without an OpenAI key

Ollama is installed on this machine. If `OPENAI_API_KEY` is empty, the app uses local AI automatically:

```powershell
ollama pull qwen2.5:1.5b
```

Then restart the dev server. `/api/health` should show `"provider": "ollama"`. Voice conversation then uses Chrome/Edge speech recognition, the local model for replies, and browser speech synthesis. The speaking room has an English/العربية language toggle in this mode.

### Option A — no database (simplest)

Leave Supabase variables empty. All profile data, vocabulary, conversations, progress and usage are stored in browser `localStorage`. The app is fully usable offline for saved data and lessons.

### Option B — Supabase Local (Docker required)

```powershell
# install the Supabase CLI once
npm.cmd install -g supabase

cd C:\Users\elie\ai-english-teacher
supabase init          # only if supabase/ folder does not exist
supabase start
```

`supabase start` prints the local API URL, anon key and service_role key. Put them in `.env.local`:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_ANON_KEY=<local anon key>
SUPABASE_SERVICE_ROLE_KEY=<local service_role key>
```

Apply the schema:

```powershell
supabase db push
# or paste supabase/migrations/0001_init.sql into the local Studio SQL editor
```

Studio opens at <http://127.0.0.1:54323>.

### Option C — hosted Supabase

Create a project at <https://supabase.com>, then copy its URL, anon key and service_role key into `.env.local` and run the same migration in the SQL editor.

## 5. Microphone permissions

WebRTC requires a secure context: `localhost` is allowed; a LAN IP over plain HTTP is not. Use Chrome or Edge for the best WebRTC/SpeechRecognition support. On first "Start conversation", the browser asks for microphone permission.

## 6. Verify

```powershell
npm.cmd run typecheck
npm.cmd run build
npm.cmd run start      # serves the production build on :3000
```

Check status: <http://localhost:3000/api/health> — it reports whether OpenAI and Supabase are configured (never secrets).
