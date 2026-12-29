"use client";

import type { TutorTask } from "./tutor-tasks";
import type { LearnerProfile, TranscriptMessage } from "./types";
import { askLocalTutor, isWebGpuAvailable, initLocalAi, getLocalAiProgress } from "./local-ai";
import { offlineTutor } from "./offline-tutor";

export type AiMode = "local" | "offline";
const MODE_KEY = "nora_ai_mode";

export function getAiMode(): AiMode {
  if (typeof window === "undefined") return "local";
  const v = window.localStorage.getItem(MODE_KEY);
  return v === "offline" ? "offline" : "local";
}

export function setAiMode(mode: AiMode) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(MODE_KEY, mode);
}

let cachedProvider: string | null = null;
export async function getProvider(): Promise<string> {
  // Local-first: no paid cloud provider by default.
  if (cachedProvider) return cachedProvider;
  cachedProvider = getAiMode() === "offline" ? "offline" : (isWebGpuAvailable() ? "local-webllm" : "offline-fallback");
  return cachedProvider;
}

function sanitize(task: TutorTask, input: unknown): unknown {
  if (task !== "assess" && task !== "extractVocabulary") return input;
  if (!Array.isArray(input)) return input;
  return (input as Array<TranscriptMessage | string>)
    .map((item) => (typeof item === "string" ? item : item?.text))
    .filter((text): text is string => typeof text === "string" && text.trim().length > 0)
    .slice(-40);
}

/** Single entry point for tutor features. Default: FREE local in-browser AI (WebLLM/WebGPU).
 *  Fallback: FREE rule-based offline tutor. No paid cloud API calls. */
export async function askTutor(
  task: TutorTask,
  profile: LearnerProfile,
  input: unknown,
): Promise<Record<string, unknown>> {
  const clean = sanitize(task, input);
  const mode = getAiMode();

  if (mode === "offline") {
    return offlineTutor(task, clean) as unknown as Record<string, unknown>;
  }

  // Local WebLLM path (free, on-device).
  if (isWebGpuAvailable()) {
    try {
      return await askLocalTutor(task, profile, clean);
    } catch (err) {
      console.warn("Local AI failed, falling back to offline tutor:", err);
      // Explicit free fallback (no cloud). Keep the app usable.
      const fallback = offlineTutor(task, clean) as unknown as Record<string, unknown>;
      return { ...fallback, _localFallback: true, _localError: err instanceof Error ? err.message : String(err) };
    }
  }

  // No WebGPU: free offline fallback (no paid cloud API).
  const fallback = offlineTutor(task, clean) as unknown as Record<string, unknown>;
  return { ...fallback, _localFallback: true, _localError: "WebGPU not available; using free offline fallback." };
}
