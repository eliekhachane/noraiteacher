"use client";

import { buildTextTutorPrompt } from "./prompts";
import { TASK_INSTRUCTIONS, TUTOR_SCHEMAS, type TutorTask } from "./tutor-tasks";
import type { LearnerProfile } from "./types";

export const DEFAULT_BROWSER_MODEL = "Qwen2.5-0.5B-Instruct-q4f16_1-MLC";

type Engine = {
  chat: {
    completions: {
      create: (options: Record<string, unknown>) => Promise<{
        choices?: Array<{ message?: { content?: string } }>;
      }>;
    };
  };
};

let enginePromise: Promise<Engine> | null = null;
let loadedModel = "";

export function supportsWebGPU(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

export async function loadBrowserEngine(
  model: string = DEFAULT_BROWSER_MODEL,
  onProgress?: (text: string, progress: number) => void,
): Promise<Engine> {
  if (!supportsWebGPU()) {
    throw new Error("In-browser AI needs WebGPU. Use a recent Chrome or Edge browser.");
  }
  if (enginePromise && loadedModel === model) return enginePromise;

  loadedModel = model;
  enginePromise = (async () => {
    const webllm = await import("@mlc-ai/web-llm");
    const engine = (await webllm.CreateMLCEngine(model, {
      initProgressCallback: (report: { text?: string; progress?: number }) => {
        onProgress?.(report.text ?? "Loading AI model…", report.progress ?? 0);
      },
    })) as unknown as Engine;
    return engine;
  })();

  try {
    return await enginePromise;
  } catch (error) {
    enginePromise = null;
    loadedModel = "";
    throw error;
  }
}

function cleanJson(text: string): string {
  return text
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
}

export async function browserTutor(
  task: TutorTask,
  profile: LearnerProfile,
  input: unknown,
  onProgress?: (text: string, progress: number) => void,
): Promise<Record<string, unknown>> {
  const engine = await loadBrowserEngine(DEFAULT_BROWSER_MODEL, onProgress);
  const instructions = `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}

Return ONLY a single JSON object that matches this JSON schema:
${JSON.stringify(TUTOR_SCHEMAS[task])}

No markdown, no commentary, JSON only.`;

  const result = await engine.chat.completions.create({
    messages: [
      { role: "system", content: instructions },
      { role: "user", content: typeof input === "string" ? input : JSON.stringify(input) },
    ],
    temperature: 0.3,
    max_tokens: 1200,
    response_format: { type: "json_object" },
  });

  const text = cleanJson(result.choices?.[0]?.message?.content ?? "");
  if (!text) throw new Error("The in-browser model returned an empty answer.");
  return JSON.parse(text) as Record<string, unknown>;
}
