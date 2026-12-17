import { NextRequest, NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { serverConfig, resolveOpenAIKey } from "@/lib/config";
import { buildTeacherInstructions } from "@/lib/prompts";
import { getCurrentUser, getSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_PROFILE, type LearnerProfile } from "@/lib/types";
import { todayKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_SDP_BYTES = 1024 * 1024;

function safetyId(userId?: string, ip?: string): string {
  const seed = userId ? `user:${userId}` : `guest:${ip ?? "unknown"}`;
  return createHash("sha256").update(seed).digest("hex").slice(0, 64);
}

function normalizeProfile(input: unknown): LearnerProfile {
  const candidate = (input ?? {}) as Partial<LearnerProfile>;
  return {
    ...DEFAULT_PROFILE,
    ...candidate,
    displayName: String(candidate.displayName ?? DEFAULT_PROFILE.displayName).slice(0, 80),
    goals: Array.isArray(candidate.goals) ? candidate.goals.slice(0, 10).map(String) : DEFAULT_PROFILE.goals,
    scenarios: Array.isArray(candidate.scenarios)
      ? candidate.scenarios.slice(0, 10).map(String)
      : DEFAULT_PROFILE.scenarios,
  };
}

async function enforceDailyLimit(user: { id: string } | null): Promise<NextResponse | null> {
  const limit = serverConfig.dailyVoiceSessionLimit;
  if (!limit || limit <= 0 || !user) return null;
  const supabase = await getSupabaseServerClient();
  if (!supabase) return null;
  const { count } = await supabase
    .from("usage_records")
    .select("id", { count: "exact", head: true })
    .eq("user_id", user.id)
    .eq("date", todayKey());
  if ((count ?? 0) >= limit) {
    return NextResponse.json(
      { error: "Daily voice session limit reached. Try again tomorrow.", code: "LIMIT_REACHED" },
      { status: 429 },
    );
  }
  return null;
}

function buildRealtimeSession(profile: LearnerProfile, includeSpeed: boolean) {
  const session: Record<string, unknown> = {
    type: "realtime",
    model: serverConfig.realtimeModel,
    instructions: buildTeacherInstructions(profile),
    audio: {
      input: {
        transcription: {
          model: serverConfig.transcribeModel,
          language: profile.nativeLanguage === "ar" ? "arabic" : "english",
        },
      },
      output: {
        voice: profile.voice || serverConfig.voice,
      },
    },
  };
  if (includeSpeed && profile.speakingRate && Math.abs(profile.speakingRate - 1) > 0.01) {
    (session.audio as Record<string, unknown>).output = {
      voice: profile.voice || serverConfig.voice,
      speed: profile.speakingRate,
    };
  }
  return session;
}

function buildLiveSession(profile: LearnerProfile) {
  return {
    type: "realtime",
    model: serverConfig.liveModel,
    instructions: buildTeacherInstructions(profile),
    audio: {
      input: {
        transcription: {
          model: serverConfig.transcribeModel,
          language: profile.nativeLanguage === "ar" ? "arabic" : "english",
        },
      },
      output: { voice: profile.voice || serverConfig.voice },
    },
  };
}

function sessionHeaders(safety: string, apiKey: string, accept?: string) {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${apiKey}`,
    "OpenAI-Safety-Identifier": safety,
  };
  if (accept) headers.Accept = accept;
  return headers;
}

async function createRealtimeCall(sdp: string, profile: LearnerProfile, safety: string, apiKey: string) {
  const headers = sessionHeaders(safety, apiKey, "application/sdp");
  const attempt = async (includeSpeed: boolean, includeTranscription: boolean) => {
    const form = new FormData();
    form.set("sdp", new Blob([sdp], { type: "application/sdp" }), "offer.sdp");
    const session = buildRealtimeSession(profile, includeSpeed);
    if (!includeTranscription) {
      delete (session.audio as Record<string, unknown>).input;
    }
    form.set("session", new Blob([JSON.stringify(session)], { type: "application/json" }), "session.json");
    return fetch("https://api.openai.com/v1/realtime/calls", {
      method: "POST",
      headers,
      body: form,
      cache: "no-store",
    });
  };

  let response = await attempt(true, true);
  if (response.status === 400) response = await attempt(false, true);
  if (response.status === 400) response = await attempt(false, false);

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Realtime session creation failed", response.status, detail.slice(0, 500));
    return NextResponse.json(
      { error: "Could not start voice session. Check your OpenAI key, model and Realtime access.", code: "UPSTREAM_ERROR" },
      { status: response.status >= 400 && response.status < 500 ? response.status : 502 },
    );
  }
  const answer = await response.text();
  return NextResponse.json({ sdp: answer, mode: "realtime", provider: "openai" });
}

async function createLiveSession(sdp: string, profile: LearnerProfile, safety: string, apiKey: string) {
  const headers = sessionHeaders(safety, apiKey, "application/json");
  headers["Content-Type"] = "application/json";
  const attempt = async (includeTranscription: boolean) => {
    const session = buildLiveSession(profile);
    if (!includeTranscription) delete (session.audio as Record<string, unknown>).input;
    return fetch("https://api.openai.com/v1/live/sessions", {
      method: "POST",
      headers,
      body: JSON.stringify({ session, transport: { type: "webrtc", sdp } }),
      cache: "no-store",
    });
  };

  let response = await attempt(true);
  if (response.status === 400) response = await attempt(false);

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Live session creation failed", response.status, detail.slice(0, 500));
    return NextResponse.json(
      { error: "Could not start voice session. Check OPENAI_VOICE_MODE and model access.", code: "UPSTREAM_ERROR" },
      { status: response.status >= 400 && response.status < 500 ? response.status : 502 },
    );
  }
  const data = (await response.json()) as { transport?: { sdp?: string }; session?: { id?: string } };
  if (!data.transport?.sdp) {
    return NextResponse.json({ error: "Session did not include an SDP answer.", code: "UPSTREAM_ERROR" }, { status: 502 });
  }
  return NextResponse.json({
    sdp: data.transport.sdp,
    sessionId: data.session?.id,
    mode: "live",
    provider: "openai",
  });
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { sdp?: string; profile?: unknown };
    if (typeof body.sdp !== "string" || !body.sdp.trim() || Buffer.byteLength(body.sdp) > MAX_SDP_BYTES) {
      return NextResponse.json({ error: "A valid SDP offer is required." }, { status: 400 });
    }
    if (serverConfig.aiProvider === "browser" || serverConfig.aiProvider === "openrouter") {
      return NextResponse.json(
        { error: "Voice for this provider runs through the browser microphone + tutor API.", code: "LOCAL_VOICE" },
        { status: 503 },
      );
    }
    const apiKey = resolveOpenAIKey(request.cookies.get("aiet_key")?.value);
    if (!apiKey) {
      return NextResponse.json(
        {
          error: "No OpenAI key is configured. Add OPENAI_API_KEY on the server, or paste your key in Settings → AI key.",
          code: "NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }

    const user = await getCurrentUser();
    const limitError = await enforceDailyLimit(user);
    if (limitError) return limitError;

    const profile = normalizeProfile(body.profile);
    const safety = safetyId(user?.id, request.headers.get("x-forwarded-for") ?? undefined);
    const result =
      serverConfig.voiceMode === "live"
        ? await createLiveSession(body.sdp, profile, safety, apiKey)
        : await createRealtimeCall(body.sdp, profile, safety, apiKey);

    // Best-effort usage logging (never block the voice session on DB errors).
    if (user) {
      try {
        const supabase = await getSupabaseServerClient();
        await supabase?.from("usage_records").insert({
          user_id: user.id,
          date: todayKey(),
          voice_sessions: 1,
        });
      } catch {
        /* ignore */
      }
    }

    return result;
  } catch (error) {
    console.error("Session route error", error);
    return NextResponse.json({ error: "Unexpected server error." }, { status: 500 });
  }
}
