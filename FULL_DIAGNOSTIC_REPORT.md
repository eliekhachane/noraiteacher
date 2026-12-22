# Nora — Full Application Diagnostic Report

Date: 2026-12-22
Production: https://noraiteacher.vercel.app

## 1. Scope

- All 22 UI pages visited live in Chromium; console errors and HTTP failures collected.
- All 7 `/api/tutor` task schemas tested live.
- Security/auth validation on `/api/admin`, `/api/tutor`, `/api/tts`, `/api/realtime/session`, `/auth/callback`.
- Interactive flows: typed chat + correction, Grammar Coach, Vocabulary Trainer + SRS, AI level assessment, voice conversation multi-turn.
- Full source audit of all 51 TS/TSX files.
- Laptop microphone hardware tested directly and fed through the live pipeline.

## 2. Findings & repairs

### P0 — Core feature bugs (fixed)
| # | Finding | Repair |
|---|---|---|
| 1 | `useVoiceTeacher`: `closingRef` never reset in `cleanup()`, so OpenAI Realtime sessions could not be restarted | `cleanup()` resets `closingRef`; `stop()` stores and cancels its 2.5 s timer |
| 2 | `useVoiceTeacher.start()` returned `void`, so `VoiceTeacher` always thought start failed and immediately ended the conversation (OpenAI provider) | `start()` returns `Promise<boolean>` |
| 3 | `VoiceTeacher.onUserFinal` read stale `state.conversations` after `await`, so grammar corrections attached to the wrong/missing message and vocabulary extraction used stale samples | Use `getState()` after the await |
| 4 | `/api/tutor` returned HTTP 200 with canned `offlineTutor` data on any provider failure. `progress` overwrote the user's real CEFR level with `"A2"`; `vocabulary` saved placeholder definitions | Production now returns explicit 502/503 errors; canned fallback is strictly opt-in via `ALLOW_OFFLINE_FALLBACK=true` |
| 5 | Provider switching to `openai` mid-session left a zombie local microphone session | `useEffect` stops `speechVoice` when provider changes |
| 6 | `useVoiceTeacher.handleEvent` used a stale `assistantPartial` closure, dropping assistant replies when `done` events were empty | `assistantPartialRef` |

### P1 — Security (fixed)
| # | Finding | Repair |
|---|---|---|
| 7 | `/auth/callback` open redirect via `next=@evil.com` / `//evil.com`; ignored `exchangeCodeForSession` error | Strict same-origin path validation; auth errors redirect to `/settings?auth_error=...` |
| 8 | Unthrottled paid AI proxies; no audio upload size cap; debug hex dumps in logs | `src/lib/rate-limit.ts` (best-effort per-instance limits on tutor/transcribe/tts), 10 MB audio cap, removed hex dumps |
| 9 | `resolveOpenAIKey` did not URL-decode cookie value, breaking keys with `+`, `/`, `=` | Decode cookie before validation |
| 10 | Unclamped profile fields in `/api/tutor` system prompt | Clamp `displayName`, `goals`, `scenarios` |
| 11 | Non-constant-time admin key check; unbounded `usage_records` dump | `timingSafeEqual`, `.limit(1000)` |

### P2 — Reliability & UX (fixed)
- **`useLocalVoiceTeacher`**: keep a ref to server-TTS `<audio>` so `stop`/`interrupt`/`speak` actually stop playback; 30 s TTS watchdog; `start()` active-session guard; typed `sendText` works after voice error; accurate diagnostics engine reporting.
- **Voice conversation heartbeat** (previous deploy): guarantees listening resumes after TTS; verified 3+ consecutive turns.
- **`store.ts`**: defensive validation of stored JSON arrays and cross-tab `storage` synchronization.
- **`srs.ts`**: "Again" now keeps the card due immediately instead of pushing it to tomorrow.
- **`listening`**: cancels prior speech when switching passages; guards `onend` against stale utterances.
- **`settings`**: validates/clamps daily goal, catches auth promise rejections.
- **`diagnostics`**: `try/finally` prevents permanently stuck "Running..."; report privacy note now accurately mentions transcript/UA.
- **`pronunciation`**: guards `recognition.start()` against double-click `InvalidStateError`.
- **App-wide**: added `icons` metadata → `/favicon.ico` 404 eliminated; removed unused `@huggingface/transformers` and `@mlc-ai/web-llm` (45 packages, 0 vulnerabilities).

## 3. Verification results

| Check | Result |
|---|---|
| `npx tsc --noEmit` | PASS |
| `npm run build` (Next.js 16.5.2) | PASS |
| All 22 pages loaded in browser, JS errors | **PASS — 0 errors** |
| `/favicon.ico` 404 across pages | **PASS — eliminated** |
| 7/7 `/api/tutor` tasks valid JSON schemas | PASS |
| API auth/validation (admin 401, bad SDP 400, unknown task 400, empty TTS 400) | PASS |
| Auth open-redirect `next=@evil.com` | **PASS — redirected to `/dashboard`** |
| Typed chat + grammar correction | PASS |
| Vocabulary lookup + SRS save | PASS |
| AI CEFR assessment + Arabic summary | PASS |
| Grammar Coach (bilingual explanation) | PASS |
| Laptop real microphone capture → Groq STT → tutor → TTS | PASS |
| Continuous automatic voice turns (no clicks) | PASS — 200s across transcribe/tutor/tts |
| Physical Android / iPhone / Firefox mic hardware | **NOT TESTED by automation** |

## 4. Environment & cost

Server-side only: `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY`, `GROQ_API_KEY`, optional `OPENAI_API_KEY`, optional Supabase vars, optional `ADMIN_SETUP_KEY`. `ALLOW_OFFLINE_FALLBACK` defaults to false.

Note: the OpenRouter and Groq keys previously pasted in chat are exposed and should be rotated.

## 5. Remaining limitations
- Supabase is unconfigured → progress lives in browser localStorage; daily usage limits only apply to signed-in users, so best-effort per-IP rate limits protect the paid proxies.
- OpenAI Realtime path is untested without an OpenAI key.
- Free OpenRouter models can rate-limit (429); errors are now surfaced clearly rather than replaced with canned replies.
- Real mobile hardware tests require the user's devices; Settings → Voice Diagnostic Center exports a secret-free report.
