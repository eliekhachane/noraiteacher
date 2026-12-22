import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";
import { allowRequest, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!allowRequest(`tts:${clientKey(request)}`, 120, 60_000)) {
      return NextResponse.json({ error: "Too many speech requests. Try again shortly." }, { status: 429 });
    }
    if (!serverConfig.openrouterApiKey) {
      return NextResponse.json({ error: "OPENROUTER_API_KEY is not configured." }, { status: 503 });
    }
    const body = (await request.json()) as { text?: string; voice?: string };
    const text = (body.text ?? "").trim().slice(0, 1000);
    if (!text) return NextResponse.json({ error: "Missing text." }, { status: 400 });

    // The free OpenRouter TTS model only supports a limited voice set.
    // Try the requested voice first, then fall back to "alloy" (known-working).
    const voices = [...new Set([body.voice || "alloy", "alloy"])];
    let lastError = "";
    for (const voice of voices) {
      const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${serverConfig.openrouterApiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model: serverConfig.openrouterTtsModel,
          input: text,
          voice,
          format: "mp3",
        }),
        cache: "no-store",
        signal: AbortSignal.timeout(60000),
      });
      if (response.ok) {
        const audio = await response.arrayBuffer();
        return new NextResponse(audio, {
          status: 200,
          headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
        });
      }
      lastError = `voice=${voice}: HTTP ${response.status} ${(await response.text().catch(() => "")).slice(0, 160)}`;
      console.warn("TTS voice failed, trying fallback", lastError);
    }
    return NextResponse.json({ error: `TTS unavailable. ${lastError}` }, { status: 502 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "TTS failed." }, { status: 500 });
  }
}
