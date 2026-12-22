import { NextRequest, NextResponse } from "next/server";
import { serverConfig, activeProvider, resolveOpenAIKey } from "@/lib/config";
import { buildTextTutorPrompt } from "@/lib/prompts";
import { getCurrentUser, getSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_PROFILE, type LearnerProfile, type TranscriptMessage } from "@/lib/types";
import { todayKey } from "@/lib/utils";
import { TASK_INSTRUCTIONS, TUTOR_SCHEMAS, type TutorTask } from "@/lib/tutor-tasks";
import { offlineTutor } from "@/lib/offline-tutor";
import { allowRequest, clientKey } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Task = TutorTask;
const SCHEMAS = TUTOR_SCHEMAS;

function normalizeProfile(input: unknown): LearnerProfile {
  const candidate = (input ?? {}) as Partial<LearnerProfile>;
  return {
    ...DEFAULT_PROFILE,
    ...candidate,
    displayName: String(candidate.displayName ?? DEFAULT_PROFILE.displayName).slice(0, 80),
    goals: Array.isArray(candidate.goals) ? candidate.goals.slice(0, 10).map(String).map(g => g.slice(0, 80)) : DEFAULT_PROFILE.goals,
    scenarios: Array.isArray(candidate.scenarios) ? candidate.scenarios.slice(0, 10).map(String).map(s => s.slice(0, 80)) : DEFAULT_PROFILE.scenarios,
  };
}

function sanitizeMessages(input: unknown) {
  if (!Array.isArray(input)) return input;
  return (input as Array<TranscriptMessage | string>)
    .map((item) => (typeof item === "string" ? item : item?.text))
    .filter((text): text is string => typeof text === "string" && text.trim().length > 0)
    .slice(-40);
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
      "X-Title": "Nora - AI English Teacher",
    },
    body: JSON.stringify({
      model: serverConfig.openrouterModel,
      messages: [
        {
          role: "system",
          content: `${buildTextTutorPrompt(profile, TASK_INSTRUCTIONS[task])}\n\nReturn ONLY a valid JSON object matching this schema:\n${JSON.stringify(SCHEMAS[task])}`,
        },
        { role: "user", content: typeof input === "string" ? input : JSON.stringify(input) },
      ],
      temperature: 0.2,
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

async function askOpenAI(
  task: Task,
  profile: LearnerProfile,
  input: unknown,
  apiKey: string,
): Promise<Record<string, unknown>> {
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

    if (!allowRequest(`tutor:${clientKey(request)}`, 180, 60_000)) {
      return NextResponse.json({ error: "Too many requests. Try again shortly." }, { status: 429 });
    }

    const apiKey = resolveOpenAIKey(request.cookies.get("aiet_key")?.value);
    const provider = activeProvider();
    const noKey = (provider === "openrouter" && !serverConfig.openrouterApiKey) || (provider === "openai" && !apiKey);
    const profile = normalizeProfile(body.profile);
    const input = task === "assess" || task === "extractVocabulary" ? sanitizeMessages(body.input) : body.input;
    if (noKey) {
      if (serverConfig.allowOfflineFallback) {
        return NextResponse.json({ result: offlineTutor(task, input), offline: true });
      }
      return NextResponse.json(
        { error: serverConfig.openrouterApiKey ? "No OpenAI key configured." : "AI provider is not configured on the server.", code: "NOT_CONFIGURED" },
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

    let result: Record<string, unknown>;
    try {
      result = provider === "openrouter" ? await askOpenRouter(task, profile, input) : await askOpenAI(task, profile, input, apiKey);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      console.error("Tutor provider failed", task, message);
      if (serverConfig.allowOfflineFallback) {
        result = { ...offlineTutor(task, input), _fallback: true, _error: message };
      } else {
        return NextResponse.json(
          { error: `AI tutor unavailable: ${message}`, code: "PROVIDER_UNAVAILABLE" },
          { status: 502 },
        );
      }
    }

    if (user) {
      try {
        const supabase = await getSupabaseServerClient();
        await supabase?.from("usage_records").insert({ user_id: user.id, date: todayKey(), text_requests: 1 });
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
