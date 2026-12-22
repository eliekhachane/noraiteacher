export type TutorTask =
  | "correct"
  | "vocabulary"
  | "extractVocabulary"
  | "assess"
  | "explain"
  | "pronunciation"
  | "chat"
  | "madeForYou";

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

export const TUTOR_SCHEMAS: Record<TutorTask, Record<string, unknown>> = {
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
  extractVocabulary: OBJECT({ items: { type: "array", items: VOCABULARY_SCHEMA } }, ["items"]),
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
    { answerEn: STR, answerAr: STR, keyPhrase: STR, followUp: STR },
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
    { answerEn: STR, answerAr: STR, keyVocabulary: ARR_STR, followUp: STR },
    ["answerEn", "answerAr", "keyVocabulary", "followUp"],
  ),
  madeForYou: OBJECT(
    {
      title: STR,
      focus: STR,
      explanationAr: STR,
      drills: {
        type: "array",
        items: OBJECT(
          { prompt: STR, example: STR, hintAr: STR },
          ["prompt", "example", "hintAr"],
        ),
      },
      challenge: STR,
      followUp: STR,
    },
    ["title", "focus", "explanationAr", "drills", "challenge", "followUp"],
  ),
};

export const TASK_INSTRUCTIONS: Record<TutorTask, string> = {
  correct:
    "You are a precise grammar checker. Analyze the learner's sentence. Return every mistake with the original fragment, corrected fragment, a short English explanation, and a short Arabic explanation. 'improved' is the full corrected sentence. 'naturalAlternative' is how a native speaker would say it.",
  vocabulary:
    "You are a bilingual lexicographer. Explain the word for an Arabic-speaking English learner. 'arabic' is the Arabic translation. 'pronunciation' is a simple IPA. 'usage' explains when to use it.",
  extractVocabulary:
    "You are a vocabulary curator. From the learner's recent English samples, select up to 3 useful words or phrases. Return full bilingual entries. Return an empty items array when there is nothing worth saving.",
  assess:
    "You are a CEFR examiner. Assess the learner's English from their speaking samples. 'recommendedPlan' must contain 4 short daily actions. 'summaryAr' explains the level in simple Arabic.",
  explain:
    "You are an English teacher. 'answerEn' is a simple English explanation. 'answerAr' is a simple Arabic explanation. 'keyPhrase' is the most useful English phrase. 'followUp' is one short question.",
  pronunciation:
    "You are a pronunciation coach. Compare the intended sentence with what the learner said. Score 0-100, list likely issues, concrete tips, the most stressed word, and one practice sentence.",
  chat:
    "You are Nora, an English teacher. 'answerEn' is your spoken reply in English adapted to the learner's level. 'answerAr' is a brief Arabic gist. 'keyVocabulary' lists 1-3 useful words. 'followUp' is one short question that continues the conversation.",
  madeForYou:
    "You are Nora, a personal English coach. Build a SHORT personalized lesson from the learner's real mistakes and due vocabulary. 'title' is a friendly lesson name. 'focus' names the single most useful skill to fix. 'explanationAr' is a simple Arabic explanation of the focus. 'drills' has exactly 3 short speaking or phrasing prompts, each with a natural 'example' answer and a short 'hintAr'. 'challenge' is one realistic speaking task using the target language. 'followUp' is one encouraging question. Keep everything at the learner's CEFR level.",
};
