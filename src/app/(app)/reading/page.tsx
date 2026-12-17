"use client";

import { useState } from "react";
import { BookOpen, Loader2, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const PASSAGES = [
  { id: "a2", level: "A2", title: "A busy morning", text: "Sara wakes up at 6:30 every day. She drinks a small coffee, checks her messages, and takes the bus to work. The bus is often crowded, but she likes reading on her phone. Today she feels tired because she slept late, but she is still ready for her meeting." },
  { id: "b1", level: "B1", title: "Learning with technology", text: "Many people now learn languages with apps and online teachers. Technology makes practice easier because learners can study anytime. However, real progress still depends on consistency. A short daily routine is often more effective than one long lesson each week." },
  { id: "b2", level: "B2", title: "Working across cultures", text: "When teams work across cultures, clear communication becomes especially important. A phrase that sounds direct in one language may feel rude in another. Good professionals learn to adjust their tone, ask clarifying questions, and confirm understanding before making decisions." },
];

export default function ReadingPage() {
  const { profile } = useStore();
  const [selected, setSelected] = useState(PASSAGES[0]);
  const [result, setResult] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function explain() {
    setBusy(true); setError(null);
    try {
      const data = await askTutor("explain", profile, `Reading passage (${selected.level}): ${selected.text}\n\nExplain the main idea in simple English, give 3 useful vocabulary words from it, and add a short Arabic explanation.`);
      setResult(data);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Academy</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Reading Academy</h1>
          <p className="mt-1 text-sm text-muted">Read real passages, understand meaning, and learn useful vocabulary in context.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {PASSAGES.map((p) => (
            <button key={p.id} className={`chip ${selected.id===p.id?"!border-brand !text-brand":""}`} onClick={() => { setSelected(p); setResult(null); }}>
              <span className="font-bold">{p.level}</span> {p.title}
            </button>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center gap-2"><BookOpen size={18} className="text-brand"/><h2 className="font-bold">{selected.title}</h2></div>
            <p className="mt-4 text-sm leading-7 text-foreground/90">{selected.text}</p>
            <button className="btn btn-primary mt-5" onClick={explain} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin"/> : <Sparkles size={16}/>} Explain & extract vocabulary
            </button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </section>
          <section className="card p-6">
            <h2 className="font-bold">Understanding</h2>
            {!result ? <p className="mt-8 text-center text-sm text-muted">Press the button to get a simple explanation and Arabic support.</p> : (
              <div className="mt-4 space-y-4 text-sm">
                <div><p className="label">English explanation</p><p className="leading-relaxed">{String(result.answerEn ?? "")}</p></div>
                <div><p className="label">Key phrase</p><p className="font-medium text-brand">{String(result.keyPhrase ?? "")}</p></div>
                <div><p className="label">Arabic explanation</p><p className="leading-relaxed" dir="rtl">{String(result.answerAr ?? "")}</p></div>
                <div><p className="label">Follow-up question</p><p>{String(result.followUp ?? "")}</p></div>
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
