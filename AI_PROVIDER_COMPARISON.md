# Nora — AI & Cloud Provider Comparison

Research date: 2026-12-17. Prices change; always verify the linked official pages.

| Provider | Use | Free allowance / pricing | Arabic | Quality & notes | Decision |
| --- | --- | --- | --- | --- | --- |
| OpenRouter | Text tutor, structured output | Pay-as-you-go; many low-cost models; audio endpoints require at least $0.50 balance | Model dependent | OpenAI-compatible API, many models, fast integration | **Selected** for text tutor (key configured) |
| OpenAI Realtime | Lowest-latency voice | Paid audio; no permanent free tier; WebRTC session tokens | Supported by recent realtime models | Best latency and natural turn-taking | Optional upgrade when `OPENAI_API_KEY` is set |
| OpenAI Whisper / gpt-4o-transcribe | STT | Paid per audio minute | Arabic supported | Accurate STT via OpenRouter audio endpoint | Intended cloud STT; blocked until account has $0.50 credit |
| ElevenLabs / Deepgram | TTS / STT | Limited free tiers; paid beyond | Model dependent | High voice quality | Backup providers; not yet configured |
| Web Speech API | Browser STT/TTS | Free, browser-provided | Arabic support varies | Works in Chrome/Edge; absent in Firefox | Keep as progressive enhancement only |
| Supabase | Postgres, Auth, Storage | Generous free project tier | n/a | RLS, SSR cookies, Vercel friendly | **Selected** database; credentials pending |
| WebLLM / in-browser models | Local inference | Free | Limited | No key, but local inference and large downloads | **Rejected** — violates online-only requirement |
| Ollama | Local models | Free | Model dependent | Requires local installation | **Rejected for production** — allowed only for local dev |

## Selected configuration

- Production `AI_PROVIDER=openrouter`, model `openai/gpt-4o-mini` (cheap, reliable, structured outputs).
- Supabase for cloud persistence once credentials are provided.
- OpenAI Realtime kept as an isolated optional route for future low-latency voice.

## Cost controls implemented

- Daily voice-session and text-request limits.
- Usage records per user/day.
- Server-only keys, JSON schema validation, bounded inputs.
- Clear errors when a provider is unavailable or a limit is reached.

## References

- https://openrouter.ai/docs
- https://openrouter.ai/docs/guides/overview/multimodal/stt
- https://platform.openai.com/docs/guides/realtime-webrtc
- https://supabase.com/docs
- https://vercel.com/docs/functions
