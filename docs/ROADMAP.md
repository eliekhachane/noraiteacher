# Implementation roadmap & status

| Phase | Goal | Status |
| --- | --- | --- |
| 1 | Local foundation: Next.js + TypeScript + Tailwind, database schema, basic UI, runs locally | ✅ Done |
| 2 | Real-time AI voice conversation English/Arabic, natural replies, correction, interruption, repeat, speed | ✅ Implemented (requires API key to run) |
| 3 | English learning: grammar, vocabulary, pronunciation, listening, CEFR, scenarios | ✅ Implemented |
| 4 | Personalization: memory, progress, daily plan, reports, assessment | ✅ Implemented |
| 5 | Optional avatar, admin dashboard, cost monitoring, PWA/Android prep | 🔸 Avatar not implemented (optional by request); admin, cost, PWA done |
| 6 | Vercel deployment configuration | 🔸 Prepared; needs your GitHub/Vercel/Supabase accounts |

## Phase 2 details (highest priority)

- WebRTC session creation via `/api/realtime/session` using the OpenAI unified interface (server keeps the key).
- Alternative GPT-Live mode via `OPENAI_VOICE_MODE=live`.
- Live transcription of both sides over the `oai-events` data channel.
- Server VAD turn-taking; barge-in interruption; repeat; stop; typing fallback.
- Profile-based teacher instructions: CEFR level, correction mode, scenario, Arabic explanations.
- Post-utterance grammar correction via the text tutor, attached to the transcript.

## Deliberate non-goals so far

- **AI avatar (LiveAvatar etc.)** — explicitly optional and deferred until voice is proven in production.
- **Fully offline voice AI** — not implemented or claimed. Optional Ollama provider can be added later.
- **Cloud sync** — implemented via Supabase when configured; localStorage otherwise. Guest data is not automatically uploaded.

## Next steps once credentials are available

1. Add `OPENAI_API_KEY`, restart, run the manual voice checklist in `docs/TESTING.md`.
2. Tune model/voice names in `docs/AI_CONFIG.md` for your key's access.
3. Connect Supabase, push the migration, test auth + RLS.
4. Deploy to Vercel using `docs/VERCEL.md`.
5. Consider the optional avatar only after real users confirm voice quality.
