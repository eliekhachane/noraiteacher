# Nora Local AI Architecture (Free / No Paid API)

## Goal
Nora runs AI features **without paid AI APIs, credits, or subscriptions**. AI inference is performed locally in the user's browser when supported.

## What runs locally (free)
- **AI conversation/tutoring (LLM):** WebLLM (`@mlc-ai/web-llm`) running an open-weight MLC model in the browser via **WebGPU**.
  - Default small model: `Llama-3.2-1B-Instruct-q4f16_1-MLC` (better for low-memory/mobile).
  - Optional larger model (more capable, heavier): `Llama-3.2-3B-Instruct-q4f16_1-MLC`.
  - Models are downloaded from public model hosts on first use and cached by the browser/engine.
- **Speech recognition (STT):** Transformers.js (`@huggingface/transformers`) Whisper model in browser (WASM/WebGPU).
  - Default: `Xenova/whisper-tiny.en` (small/fastest) or `Xenova/whisper-base.en`.
  - Model downloaded once from public Hugging Face hosting and cached by browser cache.
- **Speech output (TTS):** Browser `SpeechSynthesis` (free, on-device/OS voices, no paid API).
- **Fallback (free):** Rule-based offline tutor (`src/lib/offline-tutor.ts`) when WebGPU/local LLM is unavailable. No cloud AI.

## No paid AI dependencies
- No OpenAI/Gemini/Claude paid inference.
- No paid STT/TTS APIs.
- No credit-based AI endpoints.
- The app does **not** silently switch to a paid cloud API.

## Device requirements / limitations
- **Best experience:** Desktop Chrome/Edge with WebGPU enabled, 8GB+ RAM, modern GPU.
- **WebLLM (local LLM):** Requires WebGPU. Large first download (hundreds of MB depending on model). Not suitable for low-memory devices.
- **Whisper local STT:** Requires WebAssembly; WebGPU accelerates when available. First download ~40–150MB depending on model.
- **Low-end/mobile:** May not run WebLLM reliably. Nora falls back to free offline tutor and browser speech recognition/SpeechSynthesis where available.
- **iOS/Safari/Firefox:** WebGPU/WASM/ML support varies by version; local model performance may be limited. Typed chat always works.

## Model licenses (verify before distribution changes)
- Llama 3.2 models: Meta Llama license (check allowed use/redistribution terms).
- Whisper tiny/base: MIT (OpenAI Whisper model weights licensing as published on Hugging Face; verify the specific model card).
- Transformers.js / WebLLM / onnxruntime-web: open-source licenses (Apache/MIT per package).

## Hosting
- Website hosted on Vercel (static/app hosting). AI computation is intended to run in the browser.
- Internet is required to download models on first use; model files are cached afterward.
