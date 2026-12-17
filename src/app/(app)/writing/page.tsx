"use client";

import { useState } from "react";
import { Loader2, PenLine, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const TASKS = [
  "Write a short professional email asking for a meeting.",
  "Describe your current job and responsibilities in one paragraph.",
  "Write a message apologizing for a late delivery.",
  "Write 5 sentences about your English learning goal.",
];

export default function WritingPage() {
  const { profile } = useStore();
  const [task, setTask] = useState(TASKS[0]);
  const [draft, setDraft] = useState("");
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function review() {
    if (!draft.trim()) return;
    setBusy(true); setError(null);
    try {
      const data = await askTutor("correct", profile, `Writing task: ${task}\nLearner draft:\n${draft}`);
      setResult(data);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Academy</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Writing Academy</h1>
          <p className="mt-1 text-sm text-muted">Write real messages and paragraphs, then get corrections and a more natural version.</p>
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center gap-2 text-brand"><PenLine size={18}/><h2 className="font-bold">Writing task</h2></div>
            <div className="mt-4 flex flex-wrap gap-2">
              {TASKS.map((t) => (
                <button key={t} className={`chip ${task===t?"!border-brand !text-brand":""}`} onClick={() => setTask(t)}>{t.slice(0,34)}...</button>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-border bg-surface2/60 p-4 text-sm">{task}</div>
            <label className="label mt-5" htmlFor="draft">Your draft</label>
            <textarea id="draft" className="input min-h-[220px]" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Write your answer here..." />
            <button className="btn btn-primary mt-4" onClick={review} disabled={busy || !draft.trim()}>
              {busy ? <Loader2 size={16} className="animate-spin"/> : <Sparkles size={16}/>} Review my writing
            </button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </section>
          <section className="card p-6">
            <h2 className="font-bold">AI feedback</h2>
            {!result ? <p className="mt-8 text-center text-sm text-muted">Submit a draft to see corrections and a natural rewrite.</p> : (
              <div className="mt-4 space-y-4 text-sm">
                <div><p className="label">Corrected version</p><p className="rounded-xl bg-success/10 p-3 text-success">{String(result.improved ?? "")}</p></div>
                <div><p className="label">Natural alternative</p><p className="rounded-xl bg-brand/10 p-3">{String(result.naturalAlternative ?? "")}</p></div>
                {Array.isArray(result.corrections) && (result.corrections as Array<Record<string,string>>).map((c, i) => (
                  <div key={i} className="rounded-xl border border-border p-3">
                    <p className="text-muted line-through">{c.original}</p>
                    <p className="font-medium text-success">→ {c.corrected}</p>
                    <p className="mt-1 text-xs text-muted">{c.explanationEn}</p>
                    {c.explanationAr && <p className="mt-1 text-xs text-muted" dir="rtl">{c.explanationAr}</p>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
