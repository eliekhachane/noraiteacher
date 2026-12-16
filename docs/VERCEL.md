# Vercel deployment

This project is deployed at **https://noraiteacher.vercel.app** from **https://github.com/eliekhachane/noraiteacher** (Vercel project `noraiteacher`, account `eliekhachanes-projects`).

## 1. GitHub

```powershell
cd C:\Users\elie\ai-english-teacher
git init
git add .
git commit -m "Initial AI English Teacher"
git remote add origin https://github.com/<your-user>/<your-repo>.git
git push -u origin main
```

`.env`, `.env.local`, `.env.*.local`, `.next`, `node_modules` are gitignored. **Never commit API keys.**

## 2. Import into Vercel

1. Sign in at <https://vercel.com> → **Add New → Project** → import the GitHub repo.
2. Framework preset: **Next.js** (auto-detected). Build command `npm run build`, output auto.
3. Add environment variables (Production and Preview):

| Variable | Production value |
| --- | --- |
| `NEXT_PUBLIC_APP_URL` | `https://your-domain.com` |
| `OPENAI_API_KEY` | your OpenAI project key |
| `OPENAI_VOICE_MODE` | `realtime` or `live` |
| `OPENAI_REALTIME_MODEL` / `OPENAI_LIVE_MODEL` | as in `.env.example` |
| `OPENAI_VOICE` | e.g. `marin` |
| `OPENAI_TEXT_MODEL` | e.g. `gpt-4.1-mini` |
| `OPENAI_TRANSCRIBE_MODEL` | e.g. `gpt-4o-mini-transcribe` |
| `NEXT_PUBLIC_SUPABASE_URL` | hosted Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | hosted anon key |
| `SUPABASE_SERVICE_ROLE_KEY` | hosted service_role key (server only) |
| `ADMIN_SETUP_KEY` | long random string |
| `DAILY_VOICE_SESSION_LIMIT` / `DAILY_TEXT_REQUEST_LIMIT` | your limits |

4. Deploy. Vercel builds each commit from GitHub.

## 3. Vercel compatibility notes

- No persistent server or long-lived WebSocket is required: WebRTC voice sessions are created by short-lived serverless route handlers; media flows browser ↔ OpenAI directly.
- Route handlers use the Node.js runtime (`export const runtime = "nodejs"`) — compatible with Vercel Functions.
- `/api/realtime/session` is dynamic and never statically cached.
- Supabase auth cookies are handled by `@supabase/ssr` in `src/lib/supabase/server.ts`.
- If you later enable an `edge` runtime, verify Web Crypto/Node APIs used by the session route first.

## 4. Production Supabase

1. Create a hosted Supabase project.
2. Run `supabase/migrations/0001_init.sql` in its SQL editor.
3. In Supabase Auth settings add your production URL to **Redirect URLs**: `https://your-domain.com/auth/callback`.
4. Confirm RLS is enabled on all app tables (the migration does this).
5. Use the service_role key **only** in Vercel environment variables — never in client code.

## 5. Custom domain + HTTPS

Vercel issues HTTPS certificates automatically. Add your domain under **Project → Settings → Domains**, set the DNS records Vercel provides, and update `NEXT_PUBLIC_APP_URL` and Supabase redirect URLs to the final domain. WebRTC and the microphone require HTTPS in production.

## 6. Post-deploy checks

- `GET /api/health` → `openai: true`, `supabase: true`.
- Open `/speak`, grant microphone, start a conversation, speak English and Arabic, verify live transcript and corrections.
- Sign in with a magic link, confirm history persists across devices.
- `/admin` with `ADMIN_SETUP_KEY` shows usage stats.
