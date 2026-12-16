# Testing report

## Automated checks performed (2026-12-16)

Environment: Windows 11/x64, Node v26.14.0, npm 11.21.3, Next.js 16.5.2.

| Check | Command | Result |
| --- | --- | --- |
| TypeScript | `npm.cmd run typecheck` | ✅ pass (0 errors) |
| Production build | `npm.cmd run build` | ✅ pass — 15 routes generated |
| Dev server | `npm.cmd run dev` | ✅ running on `http://localhost:3000` |
| Pages `/ /dashboard /speak /grammar /vocabulary /settings /admin` | HTTP GET | ✅ all 200 |
| PWA manifest `/manifest.webmanifest` | HTTP GET | ✅ 200 |
| `/api/health` | HTTP GET | ✅ `{status:"ok"}`, reports `openai:false`, `supabase:false` in this environment |
| `/api/realtime/session` without key | POST SDP offer | ✅ 503 `NOT_CONFIGURED` with clear message (no key leak) |
| `/api/tutor` without key | POST task | ✅ 503 `NOT_CONFIGURED` |
| `/api/admin` without key | GET | ✅ 503 `NOT_CONFIGURED` |

Routes produced by the build:

```
/  /_not-found  /admin  /api/admin  /api/health  /api/realtime/session
/api/tutor  /auth/callback  /dashboard  /grammar  /history  /listening
/practice  /progress  /pronunciation  /settings  /speak  /vocabulary
```

## Browser verification (Chromium via OpenCode browser)

| Check | Result |
| --- | --- |
| Onboarding screen renders, no console errors | ✅ |
| Complete onboarding → dashboard renders with name/level | ✅ |
| Navigate to `/speak` — large mic button, waveform, scenario selector, transcript | ✅ |
| Click mic with a synthetic mic stream → POST `/api/realtime/session` returns 503 and UI shows "OPENAI_API_KEY is not configured" | ✅ |
| Dark mode toggle | ✅ |
| Missing microphone permission now times out after 15 s with a clear error instead of hanging | ✅ |

## Local AI (no cloud key) verification

Environment: Ollama 0.40.22, model `qwen2.5:1.5b`.

| Check | Result |
| --- | --- |
| `/api/health` reports `provider: "ollama"` | ✅ |
| `/api/tutor` grammar correction returns a real corrected sentence, English + Arabic explanations | ✅ |
| `/api/tutor` chat reply used by local voice returns a real answer | ✅ |
| Speaking room shows "Local AI · no cloud key needed" and English/العربية toggle | ✅ |
| Typed message in local voice mode reaches the model (duplicate-message bug found and fixed) | ✅ |
| Browser mic permission is required; embedded headless browser denies it (expected — use Chrome/Edge normally) | ✅ |

## What was NOT tested here (requires your credentials)

- Live OpenAI Realtime handshake and audio quality — no `OPENAI_API_KEY` was available in this environment.
- Supabase auth and RLS round-trip — no Supabase project/Docker CLI in this environment.
- Actual Arabic/Lebanese recognition accuracy and interruption latency on real hardware.

The integrations are real code paths, not mocks. With credentials set, these become live immediately.

## Manual voice test checklist (do this after adding `OPENAI_API_KEY`)

1. Open `http://localhost:3000`, complete onboarding, land on `/speak`.
2. Click the microphone button; allow microphone access. Status must change to **Listening**.
3. Say: *"I am working in this company since five years."*
   - Expect: live partial transcript, then final user message with a correction (present perfect, "at", "for").
   - Expect Nora to speak the corrected sentence and ask you to repeat.
4. While she speaks, say *"stop"* — expect playback to stop (barge-in).
5. Press **Repeat** — expect the same answer again.
6. Press **Interrupt** — expect immediate stop.
7. Ask in Arabic: *"كيف أقول هذا بالإنجليزية؟"* — expect a simple Arabic explanation followed by an English phrase.
8. Change speaking speed in `/settings` and restart the session — expect slower/faster speech.
9. Open `/history` — expect the conversation and corrections saved.
10. Open `/progress` — expect practice time and messages counted.
11. Run `npm.cmd run build` again — still clean.

## Manual text-AI checks

- `/grammar`: paste "He don't like coffee" → expect structured corrections with Arabic reasons.
- `/vocabulary`: add "resilient" → expect Arabic translation, IPA, example, synonyms; rate recall and see next due date. After four spoken turns in a voice session, new words should appear here automatically.
- `/pronunciation`: load a drill, press "Say it" (Chrome/Edge), analyze → expect score and tips.
- `/progress`: after 3+ spoken sentences, run the CEFR assessment → expect level and plan.
- `/admin`: unlock with `ADMIN_SETUP_KEY` → expect provider config and usage stats.

## Offline check

Disconnect the network after visiting the app as a PWA: previously saved vocabulary, conversations and progress remain available from localStorage/service-worker cache. Voice/text AI require connectivity — this is by design and is not claimed as offline.
