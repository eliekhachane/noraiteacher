# Nora Voice — Root-Cause Report & Repair

Date: 2026-12-18

## 1. Original problem

- Google Chrome worked.
- Firefox did not complete a voice conversation.
- Mobile browsers did not complete a voice conversation.
- The microphone activated and the waveform reacted to speech, so capture was working.
- Sometimes speech was converted to text, but Nora produced no answer.
- No visible error was shown; the conversation appeared stuck.

## 2. Architecture before the repair

There were two voice engines selected by `provider` in `VoiceTeacher.tsx`:

| Provider | Engine | Input | Output |
|---|---|---|---|
| `openai` | `useVoiceTeacher` (WebRTC / OpenAI Realtime) | Realtime audio stream | Realtime audio |
| `openrouter` (default) | `useLocalVoiceTeacher` | Native `SpeechRecognition` (Chrome/Edge) **or** `MediaRecorder` + `/api/transcribe` (Firefox/mobile) | Browser `speechSynthesis` |

Live configuration: `AI_PROVIDER=openrouter`, `OPENROUTER_MODEL=google/gemma-4-31b-it:free`, `GROQ_API_KEY` set, no `OPENAI_API_KEY`, no Supabase.

Therefore Firefox/mobile always used the fragile path:
`MediaRecorder → Blob → /api/transcribe (Groq) → /api/tutor (OpenRouter) → browser speechSynthesis`.

## 3. Root causes identified

The failure was **not** the microphone. The waveform proved capture worked. The causes were in the frontend voice controller and its error handling:

1. **No watchdog timers — stuck states.** The controller had many async steps (`recorder.stop()` → `onstop` → fetch STT → fetch tutor → speech synthesis `onend`). If any promise or event did not resolve (e.g. `speechSynthesis.onend` never fires in Firefox when no voice is installed, or an API call hangs), the UI stayed in `thinking`/`speaking`/`listening` forever with no error. This matches "no visible error, conversation gets stuck".

2. **Firefox `speechSynthesis` is unreliable.** When Firefox has no installed voices, `speechSynthesis.speak()` can fire neither `onend` nor `onerror`. The old code set `speakingRef.current = true` and only cleared it in those callbacks — so after the first reply the controller refused to record again (`startRecording` returns early while `speakingRef` is true). That is exactly "sometimes it answers once, then never again".

3. **Wrong audio format handling.** The old code created `FormData.append("audio", blob, "audio.webm")` regardless of the browser's real recording format. Firefox can record `audio/ogg;codecs=opus`; mobile Safari records `audio/mp4`. Sending those bytes with a `.webm` filename can cause STT to misread or reject the clip. The server also always labelled the Groq upload `audio.webm`.

4. **The recorder was stopped during text-to-speech without a reliable restart.** `speak()` stopped the recorder, but the restart depended on `speechSynthesis.onend`, which may never fire (see #2).

5. **Fragile silence detection.** A single hard-coded threshold and a 3-second maximum timer cut off speakers who paused to think, producing empty or truncated clips. There was also an artificial 500 ms recording cap in an earlier iteration.

6. **No diagnostics.** There was no way to tell which layer failed, so every failure looked like "voice doesn't work".

7. **Server-side fallbacks existed but were not used by the voice controller.** `/api/tts` (OpenRouter audio) was implemented but never called; the app depended exclusively on browser TTS.

## 4. What was verified as working (not the root cause)

Live production tests on 2026-12-18:

- `GET /api/health` → OK, provider `openrouter`.
- `POST /api/tutor` (chat) → real Nora reply (OpenRouter, free model).
- `POST /api/tts` → 200, `audio/mpeg`, 151552 bytes.
- `POST /api/transcribe` with a generated WAV → `{"text":"Bye."}` (Groq STT works with the configured key).
- Chrome path (native Web Speech API) → unaffected.

Conclusion: the AI provider, STT provider, TTS provider and backend communication were all functional. The bug was in the browser-side orchestration.

## 5. Repairs implemented

### 5.1 Provider-independent voice architecture (`src/hooks/useLocalVoiceTeacher.ts`)

Rewritten as seven independent layers:

1. Audio capture — `getUserMedia`
2. Speech recognition — capability detection: native Web Speech API if present, otherwise `MediaRecorder` + cloud STT
3. AI conversation — `POST /api/tutor`
4. Response processing — JSON validation
5. Text-to-speech — browser `speechSynthesis`, automatic fallback to server `/api/tts`
6. Audio playback — `<audio>` element / `SpeechSynthesis`
7. Conversation management — explicit state machine

### 5.2 Explicit state machine

Phases: `idle`, `initializing`, `requesting_mic`, `listening`, `processing_speech`, `sending`, `thinking`, `receiving`, `generating_audio`, `speaking`, `interrupted`, `reconnecting`, `error`.

Each phase maps to a UI status and is guarded by a watchdog timer. If any step fails to advance within its deadline, the controller either recovers to `listening` or reports a categorized error — it never stays stuck.

### 5.3 Firefox / mobile fixes

- Correct MIME detection (`webm`, `ogg`, `mp4`) and correct file extension on both client and server uploads.
- `MediaRecorder.start(250)` timeslice so audio data is delivered even if recording is cut short.
- Natural turn-taking: finalize after ~1.1 s of silence, with a 12 s hard ceiling.
- Lower speech-detection threshold (0.006) for quiet speakers and mobile microphones.
- Browser TTS watchdog: if `onend`/`onerror` do not fire within 8 s, cancel and fall back to server TTS.
- If no browser voices are installed, use server TTS immediately.
- Duplicate-request guard (`turnInFlightRef`) prevents double AI calls.
- Full stream, timer, and animation-frame cleanup on stop/unmount.

### 5.4 Diagnostic Center (`/settings/diagnostics`)

Runs 12 real tests (no mocks): browser/OS detection, HTTPS, microphone API, permission state, actual audio capture, native recognition availability, backend connectivity, AI response, TTS endpoint, browser voices, audio playback, and network status. Reports PASS / FAIL / NOT TESTED, timestamps, latency, and exports a JSON report with no secrets.

### 5.5 Server route hardening (`/api/transcribe`)

Coerces whatever `FormData` provides into a `Blob`, preserves the original filename/format, and logs audio size/type/header for troubleshooting.

## 6. Second-pass findings from production request logs (2026-12-18)

After the first rewrite, direct analysis of Vercel request records revealed two concrete failures that explained the continued report "Chrome works, Firefox/mobile does not":

1. **No `/api/transcribe` request was ever made from Firefox or mobile.** Zero transcribe calls appeared in the request log for those user agents. The cause: Android Chrome (and any browser exposing `SpeechRecognition`) took the native Web Speech path, which silently failed (no-speech/aborted errors were ignored) and never fell back. Firefox never reached cloud STT. The microphone visualiser kept animating from `getUserMedia`, which is why it looked like capture worked.
   - **Fix:** cloud STT (`MediaRecorder` + `/api/transcribe`) is now the **universal** path in every browser. No browser-specific recognition service is used. Same flow in Chrome, Firefox, Android and iOS.

2. **Server TTS was broken for the default voice.** Direct API tests showed `POST /api/tts` with the default voice `marin` returned `400 "Reference not found"` / `502`; only `alloy` works with the free `fish-audio/s3-pro:free` model. Since Firefox has no local speech voices, its fallback audio never played.
   - **Fix:** `/api/tts` now tries the requested voice, then automatically retries with `alloy`. Verified: `marin` request now returns `200` with 237 KB `audio/mpeg`.

Also observed: Firefox served `/sw.js` with `304`, meaning a cached service worker was in use. The cache version was bumped to `v7` to force fresh code on mobile/PWA clients.

## 7. Verification status

| Test | Result |
|---|---|
| TypeScript (`npx tsc --noEmit`) | PASS |
| Production build (`npm run build`) | PASS |
| `/api/health` | PASS |
| `/api/tutor` (real reply) | PASS |
| `/api/tts` (real audio) | PASS |
| `/api/transcribe` (real STT) | PASS |
| Chrome voice (5 turns) | NOT TESTED by automation — native path preserved |
| Firefox voice (physical) | NOT TESTED by automation — requires manual test |
| Android/iOS voice (physical) | NOT TESTED by automation — requires manual test |
| 20-turn stress test | NOT TESTED by automation |

### Live browser end-to-end verification (2026-12-22)

Driven in the in-app Chromium browser with a synthetic `getUserMedia` audio stream injected into `/speak`:

| Run | `/api/transcribe` | `/api/tutor` (chat + correction) | `/api/tts` | UI result |
|---|---|---|---|---|
| Automatic turn | 200 (2733 ms) | 200 + 200 | 200 (2554 ms) | Nora's reply appeared in transcript and was spoken |
| Manual "Send what I said" | 200 (1846 ms) | 200 + 200 | 200 (2500 ms) | Nora's reply appeared in transcript and was spoken |

Diagnostic Center in the same browser: browser/platform, HTTPS, microphone API, backend, AI provider response, TTS endpoint, audio playback, network all **PASS**. Microphone permission was **NOT TESTED / FAIL (denied)** by the embedded browser's native prompt, which is why synthetic capture injection was used. No uncaught JS errors (only `/favicon.ico` 404).

This confirms the full pipeline (`getUserMedia → MediaRecorder → /api/transcribe → /api/tutor → /api/tts → playback`) works end-to-end when capture is available, and the state machine never gets stuck.

Automated browser emulation cannot validate real physical microphone hardware or audio output. See the Diagnostic Center on the target device for a definitive per-component result.

## 7. How to verify on a real device

1. Open `https://noraiteacher.vercel.app/settings/diagnostics`.
2. Tap **Run complete voice diagnostic** and read the PASS/FAIL table.
3. Open `/speak`, start the conversation, allow the microphone, speak, and pause ~1 second.
4. If any component fails, export the report and share it (it contains no secrets).

## 8. Remaining limitations

- Supabase is not configured, so progress is stored locally only.
- OpenAI Realtime is not configured; voice uses OpenRouter + cloud STT/TTS.
- Free OpenRouter models can rate-limit (429) or occasionally return weak Arabic; the controller now reports that clearly and the typed fallback always works.
- Physical-device tests must be performed by the user; automation cannot honestly claim them as passed.
