"use client";

import { browserTutor } from "./browser-ai";
import type { TutorTask } from "./tutor-tasks";
import type { LearnerProfile, TranscriptMessage } from "./types";

let cachedProvider: string | null = null;

export async function getProvider(): Promise<string> {
  if (cachedProvider) return cachedProvider;
  try {
    const response = await fetch("/api/health");
    const data = (await response.json()) as { features?: { provider?: string } };
    cachedProvider = data.features?.provider ?? "openai";
  } catch {
    cachedProvider = "openai";
  }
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

async function serverTutor(
  task: TutorTask,
  profile: LearnerProfile,
  input: unknown,
): Promise<Record<string, unknown>> {
  const response = await fetch("/api/tutor", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ task, profile, input }),
  });
  const data = (await response.json()) as { result?: Record<string, unknown>; error?: string };
  if (!response.ok) throw new Error(data.error ?? "AI tutor unavailable");
  if (!data.result) throw new Error("The AI tutor returned no result.");
  return data.result;
}

/** Single entry point for every UI feature: browser AI, Ollama, or OpenAI. */
export async function askTutor(
  task: TutorTask,
  profile: LearnerProfile,
  input: unknown,
): Promise<Record<string, unknown>> {
  const safeInput = sanitize(task, input);
  const provider = await getProvider();

  if (provider === "browser") {
    try {
      return await browserTutor(task, profile, safeInput);
    } catch (browserError) {
      // WebGPU may be unavailable or out of memory. Use the personal key if set.
      try {
        return await serverTutor(task, profile, safeInput);
      } catch {
        const detail = browserError instanceof Error ? browserError.message : String(browserError);
        throw new Error(
          `In-browser AI could not run (${detail}). Use Chrome/Edge with WebGPU, or add an OpenAI key in Settings.`,
        );
      }
    }
  }

  return serverTutor(task, profile, safeInput);
}
