# Nora — API Cost Estimate

Estimates assume the current production configuration: OpenRouter `openai/gpt-4o-mini` for tutor calls, ~30 tutor calls per active user per day, and optional cloud STT/TTS when credited. Prices change; verify on the provider sites.

## Assumptions

- Average tutor request: ~1,200 input tokens (system prompt + profile + user text), ~250 output tokens.
- 1,000 tokens ≈ $0.00015 input / $0.00060 output for a small model (indicative only).
- ~$0.00034 per tutor call; ~30 calls/day ≈ **$0.010/user/day**.
- Voice minute (STT + TTS) is the dominant cost when enabled; budget roughly **$0.005–$0.02/minute** depending on provider.

| Users | Tutor only / day | Tutor + 10 voice minutes / day | Monthly (30 days, upper case) |
| ---: | ---: | ---: | ---: |
| 1 | ~$0.01 | ~$0.11 | ~$3.30 |
| 100 | ~$1.00 | ~$11.00 | ~$330 |
| 1,000 | ~$10.00 | ~$110.00 | ~$3,300 |

These are planning figures, not quotes. Actual cost depends on model choice, token usage, audio duration, retries, and provider pricing.

## Free-tier limits

- Supabase free project: generous database/auth allowance, suitable for development and small deployments.
- Vercel Hobby: suitable for personal use; commercial use may require Pro.
- OpenRouter: no permanent unlimited free AI; audio requires at least $0.50 balance.
- Browser SpeechRecognition: free but provider-dependent and unavailable in some browsers.

## Cost controls in the app

- `DAILY_TEXT_REQUEST_LIMIT` (default 200) and `DAILY_VOICE_SESSION_LIMIT` (default 20).
- Usage recorded per user/day in `usage_records`.
- Bounded input sizes and timeouts.
- Admin dashboard reports recorded usage and estimated spend.
- Provider abstraction allows switching to cheaper models without UI changes.

## Recommendations

1. Start with `openai/gpt-4o-mini` or a cheaper OpenRouter model; upgrade only where quality matters.
2. Keep cloud TTS/STT behind explicit usage limits.
3. Monitor `/api/admin` weekly and adjust limits.
4. Enable Supabase RLS and per-user quotas before inviting other users.
