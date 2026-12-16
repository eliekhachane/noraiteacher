import { NextResponse } from "next/server";
import { activeProvider, hasOpenAI, hasSupabase, serverConfig } from "@/lib/config";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({
    status: "ok",
    version: "1.0.0",
    features: {
      openai: hasOpenAI(),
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
