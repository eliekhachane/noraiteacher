import { NextRequest, NextResponse } from "next/server";
import { serverConfig, activeProvider, resolveOpenAIKey } from "@/lib/config";
import { buildTextTutorPrompt } from "@/lib/prompts";
import { getCurrentUser, getSupabaseServerClient } from "@/lib/supabase/server";
import { DEFAULT_PROFILE, type LearnerProfile, type TranscriptMessage } from "@/lib/types";
import { todayKey } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Task = "correct" | "vocabulary" | "extractVocabulary" | "assess" | "explain" | "pronunciation" | "chat";

const OBJECT = (properties: Record<string, unknown>, required: string[]) => ({
  type: "object",
  additionalProperties: false,
  properties,
  required,
});
const STR = { type: "string" };
const ARR_STR = { type: "array", items: { type: "string" } };

const VOCABULARY_SCHEMA = OBJECT(
  {
    word: STR,
    arabic: STR,
    pronunciation: STR,
    definition: STR,
    example: STR,
    synonyms: ARR_STR,
    usage: STR,
    level: { type: "string", enum: ["A1", "A2", "B1", "B2", "C1", "C2"] },
  },
  ["word", "arabic", "pronunciation", "definition", "example", "synonyms", "usage", "level"],
);

const SCHEMAS: Record<Task, Record<string, unknown>> = {
  correct: OBJECT(
    {
      improved: STR,
      corrections: {
        type: "array",
        items: OBJECT(
          {
            original: STR,
            corrected: STR,
            explanationEn: STR,
            explanationAr: STR,
            category: { type: "string", enum: ["grammar", "vocabulary", "pronunciation", "style"] },
          },
          ["original", "corrected", "explanationEn", "explanationAr", "category"],
        ),
      },
      naturalAlternative: STR,
      tipAr: STR,
    },
    ["improved", "corrections", "naturalAlternative", "tipAr"],
  ),
  vocabulary: VOCABULARY_SCHEMA,
  extractVocabulary: OBJECT(
    { items: { type: "array", items: VOCABULARY_SCHEMA } },
    ["items"],
  ),
  assess: OBJECT(
    {
      level: { type: "string", enum: ["A1", "A2", "B1", "B2", "C1", "C2"] },
      confidence: STR,
      strengths: ARR_STR,
      weaknesses: ARR_STR,
      recommendedPlan: ARR_STR,
      summaryAr: STR,
    },
    ["level", "confidence", "strengths", "weaknesses", "recommendedPlan", "summaryAr"],
  ),
  explain: OBJECT(
    {
      answerEn: STR,
      answerAr: STR,
      keyPhrase: STR,
      followUp: STR,
    },
    ["answerEn", "answerAr", "keyPhrase", "followUp"],
  ),
  pronunciation: OBJECT(
    {
      score: { type: "number" },
      issues: ARR_STR,
      tips: ARR_STR,
      stressedWord: STR,
      practiceSentence: STR,
    },
    ["score", "issues", "tips", "stressedWord", "practiceSentence"],
  ),
  chat: OBJECT(
    {
      answerEn: STR,
      answerAr: STR,
      keyVocabulary: ARR_STR,
      followUp: STR,
    },
    ["answerEn", "answerAr", "keyVocabulary", "followUp"],
  ),
};

function taskInstructions(task: Task): string {
  switch (task) {
    case "correct":
      return `You are a precise grammar checker. Analyze the learner's sentence. Return every mistake with the original fragment, corrected fragment, a short English explanation, and a short Arabic explanation. "improved" is the full corrected sentence. "naturalAlternative" is how a native speaker would say it. Keep all text speakable and concise.`;
    case "vocabulary":
      return `You are a bilingual lexicographer. Explain the given word or phrase for an Arabic-speaking English learner. "arabic" is the Arabic translation (mention Lebanese usage when relevant). "pronunciation" is a simple IPA plus an Arabic approximation. "usage" explains when to use it. Do not invent meanings.`;
    case "extractVocabulary":
      return `You are a vocabulary curator. From the learner's recent English conversation samples, select up to 3 genuinely useful words or phrases at or just above their level that a learner would benefit from saving. For each, return the full bilingual entry with Arabic translation, simple pronunciation, definition, example, synonyms and practical usage. Return an empty items array when there is nothing worth saving. Do not invent words that do not appear in the samples.`;
    case "assess":
      return `You are a CEFR examiner. Assess the learner's English from the provided speaking samples. Be honest but encouraging. "recommendedPlan" must contain 4 short, concrete daily actions. "summaryAr" explains the level in simple Arabic.`;
    case "explain":
      return `You are an English teacher. Answer the learner's question. "answerEn" is a simple English explanation. "answerAr" is a simple Arabic explanation (Lebanese-friendly). "keyPhrase" is the most useful English phrase to remember. "followUp" is one short question to keep the conversation going in English.`;
    case "pronunciation":
      return `You are a pronunciation coach. Compare the intended sentence with what the learner actually said (we only have their transcript, so infer likely pronunciation issues from substitution patterns). Give a score from 0 to 100, likely issues, concrete tips including word stress, the most stressed word, and one short practice sentence.`;
    case "chat":
      return `You are the English teacher Nora. Answer the learner's message naturally. "answerEn" is your spoken reply in English adapted to their level. "answerAr" is a brief Arabic gist only when helpful. "keyVocabulary" lists 1-3 useful words from your reply. "followUp" is one short question that continues the conversation.`;
  }
}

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
  const instructions = `${buildTextTutorPrompt(profile, taskInstructions(task))}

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

async function askModel(
  task: Task,
  profile: LearnerProfile,
  input: unknown,
  apiKey: string,
): Promise<Record<string, unknown>> {
  if (activeProvider() === "ollama") return askOllama(task, profile, input);

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: serverConfig.textModel,
      instructions: `${buildTextTutorPrompt(profile, taskInstructions(task))}\n\nReturn ONLY valid JSON.`,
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
    const apiKey = resolveOpenAIKey(request.cookies.get("aiet_key")?.value);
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
