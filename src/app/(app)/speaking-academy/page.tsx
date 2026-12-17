"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, MessageCircle, Mic, Send, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const PROMPTS = [
  "Introduce yourself and your goals in English.",
  "Describe your job or studies in 5 sentences.",
  "What did you do yesterday? Use past tense.",
  "Explain a technical topic you know in simple English.",
  "Give your opinion about remote work and support it.",
  "Tell a short story about a challenge you solved.",
];

export default function SpeakingAcademyPage() {
  const { profile } = useStore();
  const [prompt, setPrompt] = useState(PROMPTS[0]);
  const [answer, setAnswer] = useState("");
  const [feedback, setFeedback] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function getFeedback() {
    if (!answer.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const result = await askTutor("correct", profile, `Speaking prompt: ${prompt}\nLearner answer: ${answer}`);
      setFeedback(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Academy</p>
            <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Speaking Academy</h1>
            <p className="mt-1 text-sm text-muted">Practice structured speaking with prompts, then get real corrections and a more natural version.</p>
          </div>
          <Link href="/speak" className="btn btn-primary"><Mic size={16} /> Open Nora Live</Link>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center gap-2 text-brand"><MessageCircle size={18} /><h2 className="font-bold">Speaking prompt</h2></div>
            <div className="mt-4 flex flex-wrap gap-2">
              {PROMPTS.map((p) => (
                <button key={p} className={`chip ${prompt === p ? "!border-brand !text-brand" : ""}`} onClick={() => setPrompt(p)}>
                  {p.slice(0, 28)}...
                </button>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-border bg-surface2/60 p-4">
              <p className="text-sm font-medium">{prompt}</p>
              <p className="mt-2 text-xs text-muted">Tip: speak for 60-90 seconds. Focus on clarity, not perfection.</p>
            </div>
            <label className="label mt-5" htmlFor="answer">Your answer (type what you said)</label>
            <textarea id="answer" className="input min-h-[180px]" value={answer} onChange={(e) => setAnswer(e.target.value)} placeholder="Write or paste your spoken answer here..." />
            <button className="btn btn-primary mt-4" onClick={getFeedback} disabled={busy || !answer.trim()}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />} Get speaking feedback
            </button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </section>

          <section className="card p-6">
            <h2 className="font-bold">Feedback</h2>
            {!feedback ? (
              <p className="mt-8 text-center text-sm text-muted">Your corrections, natural alternative, and Arabic tip will appear here.</p>
            ) : (
              <div className="mt-4 space-y-4 text-sm">
                <div><p className="label">Improved version</p><p className="rounded-xl bg-success/10 p-3 text-success">{String(feedback.improved ?? "")}</p></div>
                <div><p className="label">More natural</p><p className="rounded-xl bg-brand/10 p-3">{String(feedback.naturalAlternative ?? "")}</p></div>
                {Array.isArray(feedback.corrections) && (feedback.corrections as Array<Record<string,string>>).length > 0 && (
                  <div className="space-y-2">
                    <p className="label">Corrections</p>
                    {(feedback.corrections as Array<Record<string,string>>).map((c, i) => (
                      <div key={i} className="rounded-xl border border-border p-3">
                        <p className="text-muted line-through">{c.original}</p>
                        <p className="font-medium text-success">→ {c.corrected}</p>
                        <p className="mt-1 text-xs text-muted">{c.explanationEn}</p>
                        {c.explanationAr && <p className="mt-1 text-xs text-muted" dir="rtl">{c.explanationAr}</p>}
                      </div>
                    ))}
                  </div>
                )}
                {typeof feedback.tipAr === "string" && feedback.tipAr && <div><p className="label">Arabic tip</p><p className="rounded-xl bg-surface2 p-3" dir="rtl">{feedback.tipAr}</p></div>}
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
