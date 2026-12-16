"use client";

import { useState } from "react";
import { CheckCircle2, Loader2, ScanText, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import type { Correction } from "@/lib/types";

interface Result {
  improved: string;
  corrections: Correction[];
  naturalAlternative: string;
  tipAr: string;
}

const EXAMPLES = [
  "I am working in this company since five years.",
  "He don't like coffee but he drink tea every morning.",
  "If I would have time, I will call you yesterday.",
  "I have never been to Lebanon before, but I want go there next summer.",
];

export default function GrammarPage() {
  const { profile } = useStore();
  const [sentence, setSentence] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyze() {
    if (!sentence.trim() || busy) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "correct", profile, input: sentence }),
      });
      const data = (await response.json()) as { result?: Result; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Tutor unavailable");
      setResult(data.result ?? null);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Grammar Coach</h1>
          <p className="mt-1 text-sm text-muted">
            Paste any sentence. Nora explains every mistake in English and Arabic, then gives you the natural version.
          </p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="card p-6">
            <label className="label" htmlFor="sentence">Your sentence</label>
            <textarea
              id="sentence"
              className="input min-h-32 resize-y leading-relaxed"
              placeholder="Write what you want to say…"
              value={sentence}
              onChange={(event) => setSentence(event.target.value)}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {EXAMPLES.map((example) => (
                <button key={example} className="chip hover:border-brand" onClick={() => setSentence(example)}>
                  Try example
                </button>
              ))}
            </div>
            <button className="btn btn-primary mt-5 w-full" onClick={analyze} disabled={busy || !sentence.trim()}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <ScanText size={17} />}
              {busy ? "Analyzing…" : "Analyze & correct"}
            </button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <Sparkles size={18} className="text-brand" /> Correction report
            </h2>
            {!result && !busy && (
              <p className="mt-8 text-center text-sm text-muted">Your detailed correction report appears here.</p>
            )}
            {busy && (
              <div className="mt-8 grid place-items-center">
                <Loader2 className="animate-spin text-brand" size={26} />
              </div>
            )}
            {result && (
              <div className="mt-4 space-y-4">
                <div className="rounded-2xl border border-success/30 bg-success/10 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Correct sentence</p>
                  <p className="mt-1 font-semibold leading-relaxed">{result.improved}</p>
                </div>
                <div className="rounded-2xl border border-brand/25 bg-brand/10 p-4">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-muted">More natural</p>
                  <p className="mt-1 text-sm leading-relaxed">{result.naturalAlternative}</p>
                </div>
                <div className="space-y-3">
                  {result.corrections.map((correction, index) => (
                    <div key={index} className="rounded-xl border border-border bg-surface2/60 p-3 text-sm">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-muted line-through">{correction.original}</span>
                        <span className="text-muted">→</span>
                        <span className="font-semibold text-success">{correction.corrected}</span>
                        <span className="chip !py-0.5 !text-[10px]">{correction.category}</span>
                      </div>
                      <p className="mt-2 text-xs text-muted">{correction.explanationEn}</p>
                      <p className="mt-1 text-xs text-muted" dir="rtl">{correction.explanationAr}</p>
                    </div>
                  ))}
                  {result.corrections.length === 0 && (
                    <p className="flex items-center gap-2 text-sm text-success">
                      <CheckCircle2 size={16} /> No mistakes — that sentence is correct!
                    </p>
                  )}
                </div>
                {result.tipAr && <p className="text-xs text-muted" dir="rtl">{result.tipAr}</p>}
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
