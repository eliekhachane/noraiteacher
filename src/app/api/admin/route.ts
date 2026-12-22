import { NextRequest, NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { hasOpenAI, hasSupabase, serverConfig } from "@/lib/config";
import { getSupabaseServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

function keysMatch(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function GET(request: NextRequest) {
  if (!serverConfig.adminSetupKey) {
    return NextResponse.json(
      { error: "ADMIN_SETUP_KEY is not configured. Add it to .env.local and restart the app.", code: "NOT_CONFIGURED" },
      { status: 503 },
    );
  }
  if (!keysMatch(request.headers.get("x-admin-key") ?? "", serverConfig.adminSetupKey)) {
    return NextResponse.json({ error: "Invalid admin key." }, { status: 401 });
  }

  const stats = {
    conversations: 0,
    vocabulary: 0,
    usageRecords: 0,
    users: 0,
  };

  if (hasSupabase()) {
    const supabase = await getSupabaseServerClient();
    if (supabase) {
      const [conversations, vocabulary, usage] = await Promise.all([
        supabase.from("conversations").select("id", { count: "exact", head: true }),
        supabase.from("vocabulary").select("id", { count: "exact", head: true }),
        supabase.from("usage_records").select("*").limit(1000),
      ]);
      stats.conversations = conversations.count ?? 0;
      stats.vocabulary = vocabulary.count ?? 0;
      stats.usageRecords = usage.data?.length ?? 0;
      const rows = (usage.data ?? []) as Array<{
        voice_sessions?: number;
        text_requests?: number;
        audio_minutes?: number;
        estimated_cost_usd?: number;
      }>;
      stats.users = new Set((usage.data ?? []).map((row) => (row as { user_id?: string }).user_id)).size;
      return NextResponse.json({
        stats,
        cost: {
          voiceSessions: rows.reduce((sum, row) => sum + (row.voice_sessions ?? 0), 0),
          textRequests: rows.reduce((sum, row) => sum + (row.text_requests ?? 0), 0),
          audioMinutes: rows.reduce((sum, row) => sum + (row.audio_minutes ?? 0), 0),
          estimatedUsd: Number(rows.reduce((sum, row) => sum + (row.estimated_cost_usd ?? 0), 0).toFixed(2)),
        },
        provider: {
          openaiConfigured: hasOpenAI(),
          voiceMode: serverConfig.voiceMode,
          realtimeModel: serverConfig.realtimeModel,
          liveModel: serverConfig.liveModel,
          textModel: serverConfig.textModel,
          voice: serverConfig.voice,
          limits: {
            voiceSessionsPerDay: serverConfig.dailyVoiceSessionLimit,
            textRequestsPerDay: serverConfig.dailyTextRequestLimit,
          },
        },
      });
    }
  }

  return NextResponse.json({
    stats,
    cost: { voiceSessions: 0, textRequests: 0, audioMinutes: 0, estimatedUsd: 0 },
    provider: {
      openaiConfigured: hasOpenAI(),
      voiceMode: serverConfig.voiceMode,
      realtimeModel: serverConfig.realtimeModel,
      liveModel: serverConfig.liveModel,
      textModel: serverConfig.textModel,
      voice: serverConfig.voice,
      limits: {
        voiceSessionsPerDay: serverConfig.dailyVoiceSessionLimit,
        textRequestsPerDay: serverConfig.dailyTextRequestLimit,
      },
    },
    note: "Supabase is not configured - showing zero cloud counts. Local data is stored in the browser.",
  });
}
