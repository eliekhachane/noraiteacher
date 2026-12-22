import "server-only";

/**
 * Server-only configuration. Never import this file into a Client Component.
 * Secrets here are read from process.env and are never exposed to the browser.
 */
export const serverConfig = {
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() ?? "",
  voiceMode: (process.env.OPENAI_VOICE_MODE ?? "realtime").toLowerCase(),
  realtimeModel: process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-1.0",
  liveModel: process.env.OPENAI_LIVE_MODEL ?? "gpt-4o-mini-realtime-preview",
  voice: process.env.OPENAI_VOICE ?? "marin",
  textModel: process.env.OPENAI_TEXT_MODEL ?? "gpt-4.1-mini",
  transcribeModel: process.env.OPENAI_TRANSCRIBE_MODEL ?? "gpt-4o-mini-transcribe",
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() ?? "",
  supabaseAnonKey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim() ?? "",
  supabaseServiceKey: process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "",
  adminSetupKey: process.env.ADMIN_SETUP_KEY?.trim() ?? "",
  dailyVoiceSessionLimit: Number(process.env.DAILY_VOICE_SESSION_LIMIT ?? 20),
  dailyTextRequestLimit: Number(process.env.DAILY_TEXT_REQUEST_LIMIT ?? 200),
  appUrl: process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000",
  // Production is cloud-only. Supported: openai, openrouter.
  aiProvider: (process.env.AI_PROVIDER ?? "openrouter").toLowerCase(),
  openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() ?? "",
  openrouterModel: process.env.OPENROUTER_MODEL ?? "google/gemma-4-31b-it:free",
  openrouterSttModel: process.env.OPENROUTER_STT_MODEL ?? "fish-audio/transcribe-2-pro:free",
  openrouterTtsModel: process.env.OPENROUTER_TTS_MODEL ?? "fish-audio/s3-pro:free",
  // Free cloud STT fallback (recommended for Firefox/mobile). Get a free key: https://console.groq.com/keys
  groqApiKey: process.env.GROQ_API_KEY?.trim() ?? "",
  groqSttModel: process.env.GROQ_STT_MODEL ?? "whisper-large-v3-turbo",
  // Explicit opt-in only: never substitute canned responses for real AI in production.
  allowOfflineFallback: process.env.ALLOW_OFFLINE_FALLBACK?.toLowerCase() === "true",
};

/** Server key, or a browser-provided key for personal (BYOK) use. */
export function resolveOpenAIKey(fromCookie?: string): string {
  const raw = fromCookie?.trim() ?? "";
  let candidate = raw;
  try {
    candidate = decodeURIComponent(raw).trim();
  } catch {
    /* keep raw if not URI-encoded */
  }
  if (candidate.startsWith("sk-") && candidate.length < 300) return candidate;
  return serverConfig.openaiApiKey;
}

export function activeProvider(): "openai" | "openrouter" {
  if (serverConfig.aiProvider === "openai") return "openai";
  if (serverConfig.aiProvider === "openrouter") return "openrouter";
  // Legacy values (ollama/browser/auto) are not supported in production.
  return serverConfig.openrouterApiKey ? "openrouter" : "openai";
}

export const hasOpenAI = () => serverConfig.openaiApiKey.length > 0;
export const hasSupabase = () =>
  serverConfig.supabaseUrl.length > 0 &&
  (serverConfig.supabaseServiceKey.length > 0 || serverConfig.supabaseAnonKey.length > 0);
