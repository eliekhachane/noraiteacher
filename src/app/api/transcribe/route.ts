import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function transcribeWithGroq(audio: Blob): Promise<{ text?: string; error?: string; status: number }> {
  const form = new FormData();
  // Preserve the original filename/format from the incoming audio
  const originalName: string = (audio as any).name || "audio.webm";
  form.append("file", audio, originalName);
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
  // Preserve the original filename/format from the incoming audio
  const originalName: string = (audio as any).name || "audio.webm";
  out.append("file", audio, originalName);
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
    const raw: any = form.get("audio");
    // Coerce into a Blob we can work with
    const audio: Blob = (raw && raw instanceof Blob) ? raw : (raw && raw instanceof File) ? raw.slice() : new Blob();
    if (!audio || audio.size === 0) {
      return NextResponse.json({ error: "Missing or empty audio file." }, { status: 400 });
    }
    // DEBUG: log audio properties
    console.log("TRANSCRIBE DEBUG: audio size=" + audio.size + " bytes, type=" + audio.type + ", name=" + ((audio as any).name || "unnamed"));
    // Also read first 4 bytes (header) to check format - convert Blob to ArrayBuffer first
    const buffer = await audio.arrayBuffer();
    const arr = new Uint8Array(buffer);
    const header = arr.slice(0, 4);
    const headerStr = Array.from(header).map(b => b.toString(16).padStart(2,'0')).join(' ');
    console.log("TRANSCRIBE DEBUG: audio header bytes (first 4): " + headerStr);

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