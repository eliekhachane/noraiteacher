import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!serverConfig.openrouterApiKey) {
      return NextResponse.json({ error: "OPENROUTER_API_KEY is not configured." }, { status: 503 });
    }
    const body = (await request.json()) as { text?: string; voice?: string };
    const text = (body.text ?? "").trim().slice(0, 1000);
    if (!text) return NextResponse.json({ error: "Missing text." }, { status: 400 });

    const response = await fetch("https://openrouter.ai/api/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${serverConfig.openrouterApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: serverConfig.openrouterTtsModel,
        input: text,
        voice: body.voice || "alloy",
        format: "mp3",
      }),
      cache: "no-store",
      signal: AbortSignal.timeout(120000),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return NextResponse.json({ error: `TTS unavailable (${response.status}). ${detail.slice(0, 200)}` }, { status: 502 });
    }

    const audio = await response.arrayBuffer();
    return new NextResponse(audio, {
      status: 200,
      headers: { "Content-Type": "audio/mpeg", "Cache-Control": "no-store" },
    });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "TTS failed." }, { status: 500 });
  }
}
