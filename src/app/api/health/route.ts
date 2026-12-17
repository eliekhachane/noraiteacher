import { NextRequest, NextResponse } from "next/server";
import { activeProvider, hasOpenAI, hasSupabase, serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const cookieKey = (request.cookies.get("aiet_key")?.value ?? "").trim();
  const hasBrowserKey = cookieKey.startsWith("sk-") && cookieKey.length < 300;
  return NextResponse.json({
    status: "ok",
    version: "1.0.0",
    features: {
      openai: hasOpenAI() || hasBrowserKey,
      serverKey: hasOpenAI(),
      browserKey: hasBrowserKey,
      supabase: hasSupabase(),
      provider: activeProvider(),
      ollamaModel: serverConfig.ollamaModel,
      voiceMode: serverConfig.voiceMode,
      realtimeModel: serverConfig.realtimeModel,
      liveModel: serverConfig.liveModel,
      textModel: serverConfig.textModel,
      voice: serverConfig.voice,
      dailyVoiceSessionLimit: serverConfig.dailyVoiceSessionLimit,
      dailyTextRequestLimit: serverConfig.dailyTextRequestLimit,
    },
  });
}
