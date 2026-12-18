# Nora — Competitive Analysis (English AI Tutors, 2025–2026)

Research date: 2026-12-18. Scope: Duolingo, ELSA Speak, Speak, Praktika, Loora, Cake, ChatGPT Voice, BBC Learning English.
Method: public official pages and encyclopedia entries. **Exact prices are region-dependent and change often — verify before quoting.** No proprietary code, logos, UI designs, or protected assets were copied.

## 1. Reference-app scan

| App | Voice interaction | Pronunciation & correction style | Personalization / CEFR | Free vs paid (approx. public pricing) |
| --- | --- | --- | --- | --- |
| **Duolingo** | Speaking exercises (say the phrase); AI video chat/roleplay with characters; Max features (2025) moved into Super in 2026 per public reporting | Short utterance scoring + "explain my mistake" AI; gamified, immediate right/wrong | CEFR-aligned courses; Duolingo Score maps A1→C2 (0–160); adaptive practice | Free with ads; Super ~US$8–13/mo (annual billing); Max ~US$25–30/mo in 2025, sunset 2026. DET is separate paid test |
| **ELSA Speak** | Speak-aloud drills, AI role-plays, avatars, accent choice (US/UK/AU), bilingual start | Flagship strength: sound-level feedback, phoneme/word scores, intelligibility-oriented drills, predicted test scores | Personalized path by level/goals/industry; CEFR gains claimed in B2B studies; 7-day trial | Free limited tier; Premium roughly US$10–15/mo / US$60–120/yr (regional); Business/Schools custom |
| **Speak** | "Learn → Practice → Apply" loop; Speak Tutor free conversation; speech-first from lesson 1 | Real-time pronunciation + phrasing feedback; explains *why* a phrase sounds awkward; repeats unlimited | Expert curriculum personalized by AI; level-based progression; "Made for You" lessons from errors | 7-day trial; Premium ~US$15–20/mo; Premium Plus ~US$25–35/mo (region-dependent); OpenAI-backed |
| **Praktika** | Lifelike AI tutors with distinct personalities/accents; real-time conversational correction; user content → lessons (PDF/photo/audio) | Pronunciation + fluency feedback after conversations; native-language explanations for beginners | 1,000+ lessons; levels from first word to fluent; IELTS/TOEFL prep; progress streaks | Free download, in-app purchases (exact price in app; roughly US$10–20/mo tier) |
| **Loora** | Always-on 1:1 AI speaking partner; real-life scenarios (interviews, meetings, small talk); session summaries | Instant feedback on pronunciation, grammar, rephrasing, accent; judgement-free tone | Bespoke LLM system tuned per learner; exam-prep positioning (TOEFL/IELTS) | Freemium + premium subscription (price shown in app; roughly US$12–20/mo) |
| **Cake** | Historically short real-world video/dialogue clips + shadowing/repeat-after with speech recognition | Light correction via recognition of repeated phrases; more vocabulary/phrase focused | Informal, bite-sized learning; weak formal CEFR framing. **Note:** `cake.me` now hosts a careers platform — verify the current English-app vendor/domain before benchmarking | Freemium with optional paid plan (historically low-cost); verify current offer |
| **ChatGPT Voice** | Low-latency natural full-duplex voice (Advanced Voice), interruptions; optional video; general-purpose | Conversational recasts and explanations, *not* systematic phoneme scoring; may be sycophantic/inaccurate | Memory + custom instructions; no CEFR curriculum unless prompted via a custom GPT | Free tier with limits; Plus ~US$20/mo; Pro ~US$200/mo; ads on free tier (2026) |
| **BBC Learning English** | Podcasts/video/audio; no conversational tutor | Native-model listening input; "6 Minute English", "The English We Speak"; no individual speech scoring | Thematic, level-labelled materials (A1–C1 style); strong authenticity, weak adaptivity | **Entirely free**; no subscription |

Takeaway: the market splits into (a) structured curriculum + scoring (Duolingo, ELSA, Speak), (b) open-ended AI conversation (Loora, Praktika, ChatGPT Voice), and (c) free authentic content (BBC). Nora currently sits between (a) and (b) but lacks credible phoneme-level scoring and a visible CEFR ladder.

## 2. Feature-level competitive analysis

Costs are per active user unless noted; they use Nora's existing figures (~US$0.00034/tutor call; ~US$0.005–0.02 per voice minute).

| Feature | Reference app | Educational benefit | Implementation approach (Nora-compatible) | Estimated operating cost | Priority (1–5) |
| --- | --- | --- | --- | --- | --- |
| Low-latency full voice conversation with interruption | ChatGPT Voice, Praktika, Loora | Builds speaking automaticity and confidence; removes typing barrier | Use OpenAI Realtime when key present; keep Web Speech + `/api/tutor` JSON fallback; server-issued short-lived tokens | ~US$0.01–0.10 per voice-min (realtime); fallback ~US$0.005–0.02/min | **5** |
| Phoneme/word-level pronunciation scoring (intelligibility-first) | ELSA, Duolingo DET | Targeted correction; CEFR "phonological control" evidence | Cloud forced-alignment / pronunciation-assessment API (Azure, Speechace, OpenRouter audio); return per-word scores; avoid accent-imitation-only scoring | ~US$0.005–0.02 per assessed utterance; custom model = high GPU cost | **4** |
| "Explain my mistake" corrections with *why*, not just right/wrong | Speak, ChatGPT Voice | Noticing hypothesis; deeper grammar/vocab acquisition | Tight JSON schema in `/api/tutor`: `{original, corrected, explanation_ar, explanation_en, cefr_tag}`; Arabic bilingual support | ~US$0.0003–0.001 per correction | **5** |
| Error-derived personalized review ("Made for You") | Speak, ELSA | Spaced repetition of actual weaknesses; efficient practice | Persist error tags in Supabase; query last N errors and inject into next lesson prompt; schedule review | ~US$0.001/user/day + negligible DB | **4** |
| Visible CEFR ladder with can-do descriptors | Duolingo, ELSA | Learner sees progress; aligns with exams and goals | Map existing CEFR assessment output to A1–C2 bands; show progress bar and unlock content; no new model needed | ~US$0 (prompt + UI) | **5** |
| AI role-play with avatars/personalities | ELSA, Praktika, Duolingo | Real-world transfer; lowers affective filter | Scenario prompts + structured JSON turns; text-first avatars; avoid copying protected character designs | ~US$0.001–0.01 per session | **4** |
| Bilingual (Arabic) scaffolding for beginners | ELSA, Praktika | Reduces cognitive load; Nora differentiator for Arabic speakers | Existing language toggle; constrain tutor JSON to bilingual fields; add native-language hint mode | ~US$0.0003 per turn | **4** |
| User-supplied content → lesson (PDF/photo/voice) | Praktika | High relevance and motivation; career/interview prep | Upload → cloud OCR/STT → tutor lesson generation; strict size limits and PII handling | ~US$0.005–0.03 per upload | **2** |
| Realistic authentic audio/video input | BBC Learning English | Native prosody, intonation, cultural context | Curated public-domain/CC clips with transcripts; listening quizzes; no generated media | ~US$0 (hosting only; check licence) | **3** |
| Test-style predictions (IELTS/TOEFL speaking) | ELSA, Duolingo DET | Goal-driven retention; premium willingness-to-pay | Composite rubric from fluency + pronunciation + grammar scores; label as estimate, not official | ~US$0.001–0.005 per attempt | **2** |
| Gamification: XP, badges, streaks, leagues | Duolingo, Speak, Praktika | Habit formation and retention | Local-first XP + Supabase sync; lightweight badges tied to CEFR milestones | ~US$0 | **3** |
| Session summaries and progress dashboards | Loora, ELSA | Metacognition; visible ROI | Post-session JSON summary (errors, new words, CEFR delta) stored in Supabase | ~US$0.0005–0.002 per session | **3** |
| Cloud persistence with RLS and per-user quotas | All major apps | Cross-device continuity; safe multi-user operation | Activate existing Supabase migration; keep usage records and daily limits | Free tier initially; ~US$0–25/mo at moderate scale | **5** |
| Free tier + clear paid upgrade path | BBC (all free), Duolingo/ELSA/Speak (freemium) | Acquisition; fair access; conversion | Keep browser SpeechRecognition + text tutor free with caps; charge for cloud voice minutes and advanced scoring | Marginal cost caps via existing `DAILY_*_LIMIT` | **4** |

## 3. Recommended next steps for Nora (highest priority first)

1. **Activate Supabase** (credentials + RLS) so progress and error logs persist — prerequisite for personalization and CEFR tracking.
2. **Make CEFR progress visible**: can-do badges A1→C2 tied to the existing assessment task.
3. **Upgrade correction JSON** to always include corrected text + bilingual reason + CEFR tag; Surface "why" in the voice room.
4. **Add a cloud STT/TTS provider** (or credited OpenRouter) so voice works outside Chrome/Edge; keep OpenAI Realtime as the low-latency tier.
5. **Build error-derived review** from stored mistakes; this is Speak's core retention loop and is cheap to implement.
6. **Prototype lightweight pronunciation scoring** using a cloud assessment API; prioritize intelligibility over "native accent", and disclose accuracy limits.
7. **Curate free BBC-style authentic clips** with transcripts as a no-cost content library.
8. Defer user-upload lessons, test-score prediction and avatar art until core voice + CEFR loop is solid.

## 4. Sources (public)

- Duolingo overview, subscriptions, Duolingo Score, AI usage: https://en.wikipedia.org/wiki/Duolingo
- ELSA Speak features/pricing: https://elsaspeak.com/en/ and https://elsaspeak.com/en/elsa-subscription
- Speak features/FAQ: https://www.speak.com/
- Praktika App Store listing: https://apps.apple.com/us/app/praktika-ai-language-tutor/id1624701477
- Loora product page: https://loora.ai/
- BBC Learning English: https://en.wikipedia.org/wiki/BBC_Learning_English and https://www.bbc.co.uk/learningenglish
- ChatGPT: https://en.wikipedia.org/wiki/ChatGPT
- Pronunciation assessment research summary: https://en.wikipedia.org/wiki/Pronunciation_assessment
- Nora's own cost/provider baselines: `API_COST_ESTIMATE.md`, `AI_PROVIDER_COMPARISON.md`, `PROJECT_STATUS.md`
