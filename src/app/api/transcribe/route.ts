import { NextRequest, NextResponse } from "next/server";
import { serverConfig } from "@/lib/config";
import { allowRequest, clientKey } from "@/lib/rate-limit";

const MAX_AUDIO_BYTES = 10 * 1024 * 1024; // 10 MB

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function transcribeWithOpenAI(audio: Blob): Promise<{ text?: string; error?: string; status: number }> {
  const form = new FormData();
  const originalName: string = (audio as any).name || "audio.webm";
  form.append("file", audio, originalName);
  form.append("model", "whisper-1");
  form.append("response_format", "json");
  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: { Authorization: `Bearer ${serverConfig.openaiApiKey}` },
    body: form,
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  const data = (await response.json().catch(() => ({}))) as { text?: string; error?: { message?: string } | string };
  if (!response.ok) {
    const msg = typeof data.error === "string" ? data.error : data.error?.message;
    return { error: msg || `OpenAI STT failed (${response.status})`, status: response.status };
  }
  return { text: (data.text || "").trim(), status: 200 };
}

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
    if (!allowRequest(`stt:${clientKey(request)}`, 120, 60_000)) {
      return NextResponse.json({ error: "Too many transcription requests. Try again shortly." }, { status: 429 });
    }
    const form = await request.formData();
    const raw: any = form.get("audio");
    // Coerce into a Blob we can work with
    const audio: Blob = (raw && raw instanceof Blob) ? raw : (raw && raw instanceof File) ? raw.slice() : new Blob();
    if (!audio || audio.size === 0) {
      return NextResponse.json({ error: "Missing or empty audio file." }, { status: 400 });
    }
    if (audio.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: "Audio file too large (max 10 MB)." }, { status: 413 });
    }
    console.log("Transcribe request", audio.size, "bytes,", audio.type);

    // Prefer Groq (free/fast). Fallback to OpenAI Whisper (if configured), then OpenRouter STT.
    const attempts: string[] = [];
    if (serverConfig.groqApiKey) {
      const r = await transcribeWithGroq(audio);
      if (r.status === 200) return NextResponse.json({ text: r.text ?? "" });
      attempts.push(`Groq: ${r.error || r.status}`);
      if (serverConfig.openaiApiKey) {
        const r2 = await transcribeWithOpenAI(audio);
        if (r2.status === 200) return NextResponse.json({ text: r2.text ?? "" });
        attempts.push(`OpenAI: ${r2.error || r2.status}`);
      }
      if (serverConfig.openrouterApiKey) {
        const r3 = await transcribeWithOpenRouter(audio);
        if (r3.status === 200) return NextResponse.json({ text: r3.text ?? "" });
        attempts.push(`OpenRouter: ${r3.error || r3.status}`);
      }
      const rateLimited = attempts.some((a) => /rate limit|429/i.test(a));
      return NextResponse.json({ error: `Voice transcription failed. ${attempts.join(" | ")}`, code: rateLimited ? "RATE_LIMITED" : "STT_FAILED" }, { status: rateLimited ? 429 : 502 });
    }

    if (serverConfig.openaiApiKey) {
      const r = await transcribeWithOpenAI(audio);
      if (r.status === 200) return NextResponse.json({ text: r.text ?? "" });
      attempts.push(`OpenAI: ${r.error || r.status}`);
    }
    if (serverConfig.openrouterApiKey) {
      const r = await transcribeWithOpenRouter(audio);
      if (r.status === 200) return NextResponse.json({ text: r.text ?? "" });
      attempts.push(`OpenRouter: ${r.error || r.status}`);
    }

    if (attempts.length > 0) {
      const rateLimited = attempts.some((a) => /rate limit|429/i.test(a));
      return NextResponse.json({ error: `Voice transcription failed. ${attempts.join(" | ")}`, code: rateLimited ? "RATE_LIMITED" : "STT_FAILED" }, { status: rateLimited ? 429 : 502 });
    }

    return NextResponse.json({
      error: "No cloud STT key configured. Add a free GROQ_API_KEY (https://console.groq.com/keys) for voice transcription.",
      code: "NOT_CONFIGURED",
    }, { status: 503 });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Transcription failed." }, { status: 500 });
  }
}