# AI configuration guide

## OpenAI Realtime voice (WebRTC)

The browser never receives your API key. Flow:

1. Browser captures mic audio and creates an `RTCPeerConnection` + an `oai-events` data channel.
2. Browser sends only its SDP offer to `POST /api/realtime/session`.
3. The server adds the teacher instructions and session config, then calls OpenAI with its standard key:
   - `OPENAI_VOICE_MODE=realtime` → multipart `POST https://api.openai.com/v1/realtime/calls` (session JSON + SDP), response is an SDP answer.
   - `OPENAI_VOICE_MODE=live` → `POST https://api.openai.com/v1/live/sessions` with `{ session, transport: { type: "webrtc", sdp } }`, response includes `transport.sdp`.
4. Browser applies the answer; audio flows over media tracks and transcripts/commands over the data channel.
5. `session.close` ends the session; final usage arrives in `session.closed`.

The route retries with a simpler session config if the provider rejects a field (speed/transcription), so model differences do not break startup.

### Environment

| Variable | Meaning |
| --- | --- |
| `OPENAI_API_KEY` | Standard project key with Realtime + Responses access. Server only. |
| `OPENAI_VOICE_MODE` | `realtime` (default) or `live`. |
| `OPENAI_REALTIME_MODEL` | Default `gpt-realtime-2.1`. |
| `OPENAI_LIVE_MODEL` | Default `gpt-live-1.1`. |
| `OPENAI_VOICE` | Default `marin`. Other voices depend on the model. |
| `OPENAI_TRANSCRIBE_MODEL` | Input transcription model, default `gpt-4o-mini-transcribe`. |
| `OPENAI_TEXT_MODEL` | Text tutor model, default `gpt-4.1-mini`. |

Models and voice names evolve quickly. Check <https://platform.openai.com/docs/guides/realtime-webrtc> and your dashboard for the models your key can access, then update the env values.

### Arabic and Lebanese Arabic

Input transcription language is set from the learner profile (`arabic` when native language is Arabic). The teacher instruction explicitly allows Lebanese Arabic, answers Arabic questions in simple Arabic, and pushes the learner back to English.

### Turn-taking, interruption and repeat

- Server VAD (`session.update` → `turn_detection: server_vad`) gives natural turn-taking.
- Speaking while Nora talks triggers `response.cancel` and stops local playback — barge-in works.
- **Repeat** sends `response.create` with instructions to repeat the previous answer verbatim.
- **Interrupt** sends `response.cancel`.
- Daily speaking rate is applied in session config (`audio.output.speed`) when supported, with a fallback.

## OpenRouter provider

Set `AI_PROVIDER=openrouter`, `OPENROUTER_API_KEY` and `OPENROUTER_MODEL` (for example `openai/gpt-4o-mini`). `/api/tutor` calls `https://openrouter.ai/api/v1/chat/completions` with strict JSON-schema output. Voice uses browser speech recognition plus this tutor, so no WebGPU or OpenAI Realtime key is needed. Keys stay on the server and are never sent to the browser. Check OpenRouter pricing/credits for your chosen model.

## Local AI mode (no cloud key)

When `OPENAI_API_KEY` is empty and `AI_PROVIDER=auto`, the app switches to a genuine local AI stack:

- `POST /api/tutor` calls `OLLAMA_URL/api/chat` with `OLLAMA_MODEL` and JSON output instead of OpenAI.
- Voice uses the browser's `SpeechRecognition` for input, the local tutor for the reply, and `speechSynthesis` for spoken output. Choose English or Arabic in the speaking room.
- This works in Chrome/Edge; other browsers can still type. Audio is processed by the browser's speech service, so it is not fully offline.

Install: `winget install --id Ollama.Ollama -e --accept-source-agreements --accept-package-agreements` then `ollama pull qwen2.5:1.5b`. Restart the app; `/api/health` reports `"provider": "ollama"`.

On Vercel, `AI_PROVIDER=openai` is set explicitly — serverless functions cannot reach a local Ollama instance. Add `OPENAI_API_KEY` in Vercel to enable cloud AI there.

## Text tutor (Responses API)

`POST /api/tutor` uses strict JSON-schema output for seven tasks: `correct`, `vocabulary`, `extractVocabulary` (automatic word capture every few voice turns), `assess`, `explain`, `pronunciation`, `chat`. The same teacher instructions from `src/lib/prompts.ts` drive both voice and text, so behaviour stays consistent.

## Correction modes

- **Gentle** — only errors that block understanding.
- **Normal** (default) — correct after the learner finishes, with short English + Arabic reasons.
- **Intensive** — correct everything and demand repetition.

The teacher is explicitly told not to interrupt mid-sentence unless asked.

## Cost and limits

- Set `DAILY_VOICE_SESSION_LIMIT` and `DAILY_TEXT_REQUEST_LIMIT` in `.env.local`.
- For signed-in users, limits are enforced from `usage_records` and each session/request is logged.
- Realtime billing includes audio duration (and a small WebRTC initialization charge credited to the running session). Check current pricing at <https://openai.com/api/pricing/> before setting limits.
- The admin dashboard shows recorded voice sessions, audio minutes, text requests and estimated USD from your own data.

## Replacing providers

The voice provider call is isolated in `src/app/api/realtime/session/route.ts` (one function per mode). The text provider is isolated in `src/app/api/tutor/route.ts`. Swapping to another realtime speech provider means implementing one route handler and mapping its events in `src/hooks/useVoiceTeacher.ts` — the UI and data layers stay unchanged. Local models (e.g. Ollama) can be added as another server-side provider; the app keeps working offline for saved lessons, vocabulary and history.
