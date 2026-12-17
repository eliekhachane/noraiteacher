import "server-only";

/**
 * Server-only configuration. Never import this file into a Client Component.
 * Secrets here are read from process.env and are never exposed to the browser.
 */
export const serverConfig = {
  openaiApiKey: process.env.OPENAI_API_KEY?.trim() ?? "",
  voiceMode: (process.env.OPENAI_VOICE_MODE ?? "realtime").toLowerCase(),
  realtimeModel: process.env.OPENAI_REALTIME_MODEL ?? "gpt-realtime-2.1",
  liveModel: process.env.OPENAI_LIVE_MODEL ?? "gpt-live-1.1",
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
  // "auto" uses OpenAI when a key exists, otherwise the local Ollama model.
  aiProvider: (process.env.AI_PROVIDER ?? "auto").toLowerCase(),
  ollamaUrl: process.env.OLLAMA_URL ?? "http://127.0.0.1:11434",
  ollamaModel: process.env.OLLAMA_MODEL ?? "qwen2.5:1.5b",
  openrouterApiKey: process.env.OPENROUTER_API_KEY?.trim() ?? "",
  openrouterModel: process.env.OPENROUTER_MODEL ?? "openai/gpt-4o-mini",
};

/** Server key, or a browser-provided key for personal (BYOK) use. */
export function resolveOpenAIKey(fromCookie?: string): string {
  const candidate = fromCookie?.trim() ?? "";
  if (candidate.startsWith("sk-") && candidate.length < 300) return candidate;
  return serverConfig.openaiApiKey;
}

export function activeProvider(): "openai" | "ollama" | "browser" | "openrouter" {
  if (serverConfig.aiProvider === "openai") return "openai";
  if (serverConfig.aiProvider === "ollama") return "ollama";
  if (serverConfig.aiProvider === "browser") return "browser";
  if (serverConfig.aiProvider === "openrouter") return "openrouter";
  return hasOpenAI() ? "openai" : "ollama";
}

export const hasOpenAI = () => serverConfig.openaiApiKey.length > 0;
export const hasSupabase = () =>
  serverConfig.supabaseUrl.length > 0 &&
  (serverConfig.supabaseServiceKey.length > 0 || serverConfig.supabaseAnonKey.length > 0);
