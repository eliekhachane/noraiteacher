import { NextRequest, NextResponse } from "next/server";
import { serverConfig, activeProvider, resolveOpenAIKey } from "@/lib/config";
import { buildTextTutorPrompt } from "@/lib/prompts";
import { getCurrentUser, getSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_PROFILE, type LearnerProfile, type TranscriptMessage } from "@/lib/types";
import { todayKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { TASK_INSTRUCTIONS, TUTOR_SCHEMAS, type TutorTask } from "@/lib/tutor-tasks";

type Task = TutorTask;
const SCHEMAS = TUTOR_SCHEMAS;

function normalizeProfile(input: unknown): LearnerProfile {
  const candidate = (input ?? {}) as Partial<LearnerProfile>;
  return { ...DEFAULT_PROFILE, ...candidate };
}

async function askOllama(
  task: Task,
  profile: LearnerProfile,
  input: unknown,
): Promise<Record<string, unknown>> {
  const schema = JSON.stringify(SCHEMAS[task]);
  const instructions = `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}

Return ONLY a single JSON object that validates against this JSON Schema:
${schema}

Do not include markdown fences, commentary, or text before/after the JSON.`;
  const response = await fetch(`${serverConfig.ollamaUrl}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: serverConfig.ollamaModel,
      stream: false,
      format: "json",
      options: { temperature: 0.3, num_predict: 1400 },
      messages: [
        { role: "system", content: instructions },
        { role: "user", content: typeof input === "string" ? input : JSON.stringify(input) },
      ],
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(
      `Local AI is unavailable (${response.status}). Install Ollama, run 'ollama pull ${serverConfig.ollamaModel}', then try again. ${detail.slice(0, 200)}`,
    );
  }
  const data = (await response.json()) as { message?: { content?: string } };
  const text = (data.message?.content ?? "").trim().replace(/^```(?:json)?|```$/g, "").trim();
  if (!text) throw new Error("The local model returned an empty response.");
  return JSON.parse(text) as Record<string, unknown>;
}

async function askOpenRouter(
  task: Task,
  profile: LearnerProfile,
  input: unknown,
): Promise<Record<string, unknown>> {
  if (!serverConfig.openrouterApiKey) throw new Error("OPENROUTER_API_KEY is not configured on the server.");
  const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${serverConfig.openrouterApiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": serverConfig.appUrl,
      "X-Title": "Lingua OS",
    },
    body: JSON.stringify({
      model: serverConfig.openrouterModel,
      messages: [
        {
          role: "system",
          content: `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}\n\nReturn ONLY valid JSON.`,
        },
        { role: "user", content: typeof input === "string" ? input : JSON.stringify(input) },
      ],
      response_format: {
        type: "json_schema",
        json_schema: { name: task, strict: true, schema: SCHEMAS[task] },
      },
      temperature: 0.4,
      max_tokens: 1200,
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(120000),
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("OpenRouter tutor failed", task, response.status, detail.slice(0, 400));
    throw new Error(`OpenRouter tutor unavailable (${response.status}). Check the key, model and credits.`);
  }
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
  const text = (data.choices?.[0]?.message?.content ?? "")
    .trim()
    .replace(/^```(?:json)?/i, "")
    .replace(/```$/, "")
    .trim();
  if (!text) throw new Error("OpenRouter returned an empty response.");
  return JSON.parse(text) as Record<string, unknown>;
}

async function askModel(
  task: Task,
  profile: LearnerProfile,
  input: unknown,
  apiKey: string,
): Promise<Record<string, unknown>> {
  if (activeProvider() === "ollama") return askOllama(task, profile, input);
  if (activeProvider() === "openrouter") return askOpenRouter(task, profile, input);

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: serverConfig.textModel,
      instructions: `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}\n\nReturn ONLY valid JSON.`,
      input: typeof input === "string" ? input : JSON.stringify(input),
      max_output_tokens: 1200,
      temperature: 0.4,
      text: {
        format: {
          type: "json_schema",
          name: task,
          strict: true,
          schema: SCHEMAS[task],
        },
      },
    }),
    cache: "no-store",
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    console.error("Tutor request failed", task, response.status, detail.slice(0, 600));
    throw new Error(`AI tutor unavailable (${response.status}). Check your API key and model access.`);
  }

  const data = (await response.json()) as {
    output_text?: string;
    output?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
  };
  const text =
    data.output_text ??
    data.output
      ?.find((item) => item.type === "message")
      ?.content?.find((part) => part.type === "output_text")?.text ??
    "";
  if (!text) throw new Error("The AI tutor returned an empty response.");
  return JSON.parse(text) as Record<string, unknown>;
}

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { task?: string; profile?: unknown; input?: unknown };
    const task = String(body.task ?? "") as Task;
    if (!Object.prototype.hasOwnProperty.call(SCHEMAS, task)) {
      return NextResponse.json({ error: "Unknown tutor task." }, { status: 400 });
    }
    if (activeProvider() === "browser") {
      return NextResponse.json(
        { error: "This deployment uses in-browser AI. Call it from the client.", code: "BROWSER_MODE" },
        { status: 503 },
      );
    }
    const apiKey = resolveOpenAIKey(request.cookies.get("aiet_key")?.value);
    if (activeProvider() === "openrouter" && !serverConfig.openrouterApiKey) {
      return NextResponse.json(
        { error: "OPENROUTER_API_KEY is not configured on the server.", code: "NOT_CONFIGURED" },
        { status: 503 },
      );
    }
    if (activeProvider() === "openai" && !apiKey) {
      return NextResponse.json(
        { error: "No OpenAI key is configured. Add it in Settings → AI key, or set OPENAI_API_KEY on the server.", code: "NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    const user = await getCurrentUser();
    if (user && serverConfig.dailyTextRequestLimit > 0) {
      const supabase = await getSupabaseServerClient();
      const { count } = (await supabase
        ?.from("usage_records")
        .select("id", { count: "exact", head: true })
        .eq("user_id", user.id)
        .eq("date", todayKey())) ?? { count: 0 };
      if ((count ?? 0) >= serverConfig.dailyTextRequestLimit) {
        return NextResponse.json({ error: "Daily tutor request limit reached." }, { status: 429 });
      }
    }

    const profile = normalizeProfile(body.profile);
    const input =
      task === "assess" || task === "extractVocabulary" ? sanitizeMessages(body.input) : body.input;
    const result = await askModel(task, profile, input, apiKey);

    if (user) {
      try {
        const supabase = await getSupabaseServerClient();
        await supabase?.from("usage_records").insert({
          user_id: user.id,
          date: todayKey(),
          text_requests: 1,
        });
      } catch {
        /* ignore */
      }
    }

    return NextResponse.json({ result });
  } catch (error) {
    console.error("Tutor route error", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Unexpected tutor error." },
      { status: 502 },
    );
  }
}

function sanitizeMessages(input: unknown) {
  if (!Array.isArray(input)) return input;
  return (input as Array<TranscriptMessage | string>)
    .map((item) => (typeof item === "string" ? item : item?.text))
    .filter((text): text is string => typeof text === "string" && text.trim().length > 0)
    .slice(-40);
}
