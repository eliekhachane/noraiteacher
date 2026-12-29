export function offlineTutor(task: string, input: unknown): Record<string, unknown> {
  const text = typeof input === "string" ? input : JSON.stringify(input ?? "");
  const lower = text.toLowerCase();
  if (task === "chat") {
    return {
      answerEn: "I can still help you practice. Try telling me about your day, your job, or a topic you like. (Local AI model is loading or unavailable on this device — full smart replies will work when the local model is ready.)",
      answerAr: "يمكنني مساعدتك في التدريب الآن. جرّب أن تتحدث عن يومك أو عملك. (أضف مفتاح AI مجاني من الإعدادات للحصول على ردود ذكية كاملة.)",
      keyVocabulary: ["practice", "describe", "improve"],
      followUp: "What would you like to talk about today?"
    };
  }
  if (task === "correct") {
    const improved = text.trim().replace(/\bi\b/g, "I").replace(/\s+/g, " ");
    return { improved: improved || text, corrections: [], naturalAlternative: improved || text, tipAr: "أضف مفتاح AI للحصول على تصحيح نحوي ذكي ومفصل." };
  }
  if (task === "vocabulary") {
    const word = text.trim().split(/\s+/)[0] || "practice";
    return { word, arabic: "تدريب/ممارسة", pronunciation: `/${word.toLowerCase()}/`, definition: `A useful English word: ${word}.`, example: `I use the word "${word}" in a sentence.`, synonyms: [], usage: "Use it in a simple sentence.", level: "A2" };
  }
  if (task === "explain") {
    return { answerEn: "This means: " + text.slice(0, 200), answerAr: "اشرح هذه العبارة بشكل بسيط. أضف مفتاح AI للحصول على شرح مفصل.", keyPhrase: "Try to use it in a sentence.", followUp: "Can you make your own sentence?" };
  }
  if (task === "pronunciation") {
    return { score: 70, issues: ["Connect AI key for detailed pronunciation analysis."], tips: ["Speak slowly and clearly.", "Stress the key word."], stressedWord: "practice", practiceSentence: text || "I am practicing my English every day." };
  }
  if (task === "assess") {
    return { level: "A2", confidence: "low (offline mode)", strengths: ["You are practicing consistently."], weaknesses: ["Connect AI key for a real assessment."], recommendedPlan: ["Speak 10 minutes daily","Review 5 words","Write 3 sentences","Listen to a short passage"], summaryAr: "هذا تقييم تقريبي بدون AI. أضف مفتاح AI للحصول على تقييم أدق." };
  }
  if (task === "extractVocabulary") {
    return { items: [] };
  }
  return { answerEn: "Practice mode is active. Add an AI key for full features.", answerAr: "وضع التدريب مفعل. أضف مفتاح AI." };
}
