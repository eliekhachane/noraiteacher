import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function transcribeWithGroq(audio: Blob): Promise<{ text?: string; error?: string; status: number }> {
  const form = new FormData();
  form.append("file", audio, "audio.webm");
  form.append("model", serverConfig.groqSttModel);
  form.append("response_format", "json");
  const response = await fetch("https://api.groq.com/openai/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${serverConfig.groqApiKey}` },
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  const data = (await response.json().catch(() => ({}))) as { text?: string; error?: { message?: string } | string };
  if (!response.ok) {
    const msg = typeof data.error === "string" ? data.error : data.error?.message;
    return { error: msg || `Groq STT failed (${response.status})`, status: response.status };
  }
  return { text: (data.text || "").trim(), status: 200 };
}

async function transcribeWithOpenRouter(audio: Blob): Promise<{ text?: string; error?: string; status: number }> {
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
    return { error: `OpenRouter STT unavailable (${response.status}). ${detail}`, status: response.status };
  }
  return { text: ((data as { text?: string }).text ?? "").trim(), status: 200 };
}

export async function POST(request: NextRequest) {
  try {
    const form = await request.formData();
    const audio = form.get("audio");
    if (!(audio instanceof Blob)) {
      return NextResponse.json({ error: "Missing audio file." }, { status: 400 });
    }

    // Prefer Groq (free tier, fast, reliable). Fallback to OpenRouter STT.
    if (serverConfig.groqApiKey) {
      const r = await transcribeWithGroq(audio);
      if (r.status === 200) return NextResponse.json({ text: r.text ?? "" });
      // If Groq fails, try OpenRouter as backup.
      if (serverConfig.openrouterApiKey) {
        const r2 = await transcribeWithOpenRouter(audio);
        if (r2.status === 200) return NextResponse.json({ text: r2.text ?? "" });
        return NextResponse.json({ error: `Groq STT failed: ${r.error || r.status}. Fallback: ${r2.error || r2.status}` }, { status: 502 });
      }
      return NextResponse.json({ error: `Groq STT failed: ${r.error || r.status}` }, { status: 502 });
    }

    if (serverConfig.openrouterApiKey) {
      const r = await transcribeWithOpenRouter(audio);
      if (r.status === 200) return NextResponse.json({ text: r.text ?? "" });
      return NextResponse.json({ error: r.error }, { status: 502 });
    }

    return NextResponse.json({
      error: "No cloud STT key configured. Add a free GROQ_API_KEY (https://console.groq.com/keys) for Firefox/mobile voice transcription.",
    }, { status: 503 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Transcription failed." }, { status: 500 });
  }
}
