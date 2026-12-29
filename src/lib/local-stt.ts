"use client";

export type LocalSttStatus = "idle" | "loading" | "ready" | "error" | "unsupported";
export type LocalSttProgress = { status: LocalSttStatus; model: string | null; progress: number; message: string };
type Listener = (p: LocalSttProgress) => void;

let transcriber: any = null;
let transcriberModel: string | null = null;
let loading: Promise<any> | null = null;
let last: LocalSttProgress = { status: "idle", model: null, progress: 0, message: "Local speech recognition not loaded." };
const listeners = new Set<Listener>();

function emit(p: LocalSttProgress) { last = p; listeners.forEach((l) => l(p)); }
export function onLocalSttProgress(l: Listener) { listeners.add(l); l(last); return () => listeners.delete(l); }
export function getLocalSttProgress() { return last; }

export function canUseLocalStt(): boolean {
  return typeof window !== "undefined" && typeof WebAssembly !== "undefined";
}

export async function initLocalStt(model = "Xenova/whisper-tiny.en"): Promise<any> {
  if (typeof window === "undefined") throw new Error("Local STT runs in the browser only.");
  if (!canUseLocalStt()) {
    emit({ status: "unsupported", model: null, progress: 0, message: "WebAssembly not available." });
    throw new Error("WebAssembly not available for local STT.");
  }
  if (transcriber && transcriberModel === model) return transcriber;
  if (loading && transcriberModel === model) return loading;
  transcriberModel = model;
  emit({ status: "loading", model, progress: 0, message: `Downloading local speech model (${model})…` });
  loading = (async () => {
    const { pipeline, env } = await import("@huggingface/transformers");
    // Cache in browser storage; do not use remote paid APIs.
    (env as any).allowLocalModels = false;
    (env as any).useBrowserCache = true;
    const t = await pipeline("automatic-speech-recognition", model, {
      progress_callback: (info: any) => {
        if (info?.status === "progress" && typeof info.progress === "number") {
          emit({ status: "loading", model, progress: Math.max(0, Math.min(1, info.progress / 100)), message: `Downloading ${info.file ?? "model"}… ${Math.round(info.progress)}%` });
        } else if (info?.status) {
          emit({ status: "loading", model, progress: last.progress, message: `Loading speech model: ${info.status}` });
        }
      },
    } as any);
    transcriber = t;
    emit({ status: "ready", model, progress: 1, message: `Local speech recognition ready (${model}).` });
    return t;
  })().catch((err) => {
    transcriber = null;
    loading = null;
    const message = err instanceof Error ? err.message : String(err);
    emit({ status: "error", model, progress: 0, message: `Local STT failed: ${message}` });
    throw err;
  });
  return loading;
}

export async function transcribeLocal(blob: Blob, model?: string): Promise<string> {
  const t = await initLocalStt(model);
  const url = URL.createObjectURL(blob);
  try {
    // transformers.js accepts a URL/audio input in browser.
    const result: any = await t(url, { chunk_length_s: 30, stride_length_s: 5, return_timestamps: false });
    const text = typeof result?.text === "string" ? result.text : "";
    return text.trim();
  } finally {
    URL.revokeObjectURL(url);
  }
}
