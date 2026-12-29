"use client";

import type { LearnerProfile } from "./types";
import type { TutorTask } from "./tutor-tasks";
import { buildTextTutorPrompt } from "./prompts";
import { TASK_INSTRUCTIONS, TUTOR_SCHEMAS } from "./tutor-tasks";

export type LocalAiStatus = "idle" | "loading" | "ready" | "error" | "unsupported";

export type LocalAiProgress = {
  status: LocalAiStatus;
  model: string | null;
  progress: number; // 0-1
  message: string;
};

type ProgressListener = (p: LocalAiProgress) => void;

let engine: any = null;
let engineModel: string | null = null;
let loadingPromise: Promise<any> | null = null;
let lastProgress: LocalAiProgress = { status: "idle", model: null, progress: 0, message: "Local AI not loaded." };
const listeners = new Set<ProgressListener>();

function emit(p: LocalAiProgress) {
  lastProgress = p;
  listeners.forEach((l) => l(p));
}

export function onLocalAiProgress(listener: ProgressListener): () => void {
  listeners.add(listener);
  listener(lastProgress);
  return () => listeners.delete(listener);
}

export function getLocalAiProgress() {
  return lastProgress;
}

export function isWebGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && Boolean((navigator as any).gpu);
}

export async function initLocalAi(model?: string): Promise<any> {
  if (typeof window === "undefined") throw new Error("Local AI runs in the browser only.");
  if (!isWebGpuAvailable()) {
    emit({ status: "unsupported", model: null, progress: 0, message: "WebGPU is not available on this device/browser." });
    throw new Error("WebGPU is not available. Use a WebGPU-capable browser (Chrome/Edge) or the local fallback.");
  }
  const chosen = model || "Llama-3.2-1B-Instruct-q4f16_1-MLC";
  if (engine && engineModel === chosen) return engine;
  if (loadingPromise && engineModel === chosen) return loadingPromise;

  engineModel = chosen;
  emit({ status: "loading", model: chosen, progress: 0, message: `Downloading local model (${chosen})… first time may take a few minutes.` });

  loadingPromise = (async () => {
    const webllm = await import("@mlc-ai/web-llm");
    const e = await webllm.CreateMLCEngine(chosen, {
      initProgressCallback: (report: any) => {
        const progress = typeof report?.progress === "number" ? report.progress : 0;
        const text = typeof report?.text === "string" ? report.text : "Loading local model…";
        emit({ status: "loading", model: chosen, progress, message: text });
      },
    });
    engine = e;
    emit({ status: "ready", model: chosen, progress: 1, message: `Local AI ready (${chosen}).` });
    return e;
  })().catch((err) => {
    engine = null;
    loadingPromise = null;
    const message = err instanceof Error ? err.message : String(err);
    emit({ status: "error", model: chosen, progress: 0, message: `Local AI failed to load: ${message}` });
    throw err;
  });

  return loadingPromise;
}

function extractJson(text: string): any {
  const trimmed = (text || "").trim().replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
  // Try direct parse
  try { return JSON.parse(trimmed); } catch {}
  // Try to find first JSON object
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) {
    try { return JSON.parse(trimmed.slice(start, end + 1)); } catch {}
  }
  throw new Error("Local AI returned invalid JSON.");
}

export async function askLocalTutor(
  task: TutorTask,
  profile: LearnerProfile,
  input: unknown,
  model?: string,
): Promise<Record<string, unknown>> {
  const e = await initLocalAi(model);
  const system = `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}\n\nReturn ONLY a valid JSON object matching this schema:\n${JSON.stringify(TUTOR_SCHEMAS[task])}`;
  const user = typeof input === "string" ? input : JSON.stringify(input);

  const result = await e.chat.completions.create({
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
    temperature: 0.2,
    max_tokens: 900,
    // Ask for JSON object; WebLLM supports response_format on some models.
    response_format: { type: "json_object" } as any,
  });

  const text = result?.choices?.[0]?.message?.content ?? "";
  if (!text) throw new Error("Local AI returned an empty response.");
  return extractJson(text) as Record<string, unknown>;
}

export async function unloadLocalAi() {
  try { await engine?.unload?.(); } catch {}
  engine = null;
  engineModel = null;
  loadingPromise = null;
  emit({ status: "idle", model: null, progress: 0, message: "Local AI unloaded." });
}
