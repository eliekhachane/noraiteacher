import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  try {
    if (!serverConfig.openrouterApiKey) {
      return NextResponse.json({ error: "OPENROUTER_API_KEY is not configured." }, { status: 503 });
    }
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: "Missing audio file." }, { status: 400 });
    }

    const out = new FormData();
    out.append("file", audio, "audio.webm");
    out.append("model", serverConfig.openrouterSttModel);

    const response = await fetch("https://openrouter.ai/api/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${serverConfig.openrouterApiKey}` },
      body: out,
      cache: "no-store",
      signal: AbortSignal.timeout(120000),
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const detail = typeof data === "object" && data && "error" in data ? JSON.stringify((data as {error:unknown}).error).slice(0, 300) : "";
      return NextResponse.json({ error: `Transcription unavailable (${response.status}). ${detail}` }, { status: 502 });
    }

    const text = (data as { text?: string }).text?.trim() ?? "";
    return NextResponse.json({ text });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Transcription failed." }, { status: 500 });
  }
}
