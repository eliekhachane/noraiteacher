"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Loader2, Mic, Sparkles, Target, Volume2 } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { recordPractice, useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Drill {
  prompt: string;
  example: string;
  hintAr: string;
}
interface Lesson {
  title: string;
  focus: string;
  explanationAr: string;
  drills: Drill[];
  challenge: string;
  followUp: string;
}

function speak(text: string, rate: number) {
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "en-US";
    u.rate = rate;
    window.speechSynthesis.speak(u);
  } catch {
    /* optional */
  }
}

export default function ForYouPage() {
  const state = useStore();
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [revealed, setRevealed] = useState<Record<number, boolean>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Derive real weak spots from saved corrections and due vocabulary.
  const evidence = useMemo(() => {
    const corrections: Array<{ original: string; corrected: string; category: string; explanationEn: string }> = [];
    for (const convo of state.conversations) {
      for (const msg of convo.messages) {
        for (const c of msg.corrections ?? []) {
          corrections.push({ original: c.original, corrected: c.corrected, category: c.category, explanationEn: c.explanationEn });
        }
      }
    }
    const dueWords = state.vocabulary.filter((v) => v.dueAt <= Date.now()).slice(0, 8).map((v) => v.word);
    const recent = corrections.slice(-8);
    const categories = [...new Set(recent.map((c) => c.category))];
    return { corrections: recent, dueWords, categories };
  }, [state.conversations, state.vocabulary]);

  async function generate() {
    setBusy(true);
    setError(null);
    setRevealed({});
    try {
      const data = (await askTutor("madeForYou", state.profile, {
        level: state.profile.level,
        goals: state.profile.goals,
        recentMistakes: evidence.corrections,
        dueWords: evidence.dueWords,
      })) as unknown as Lesson;
      if (!data?.title || !Array.isArray(data.drills)) throw new Error("Could not build a lesson right now.");
      setLesson(data);
      recordPractice(3, data.drills.length, 0);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not build a lesson.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <section className="card relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/15 blur-3xl" />
          <div className="relative flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-2xl">
              <p className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
                <Sparkles size={14} /> Made for you
              </p>
              <h1 className="mt-4 text-3xl font-extrabold tracking-tight">Practice built from your mistakes</h1>
              <p className="mt-2 text-sm text-muted">
                Nora reviews your real corrections and words due for review, then builds a short personal lesson. The more you speak, the sharper it gets.
              </p>
            </div>
            <button className="btn btn-primary !px-5 !py-3" onClick={() => void generate()} disabled={busy}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Sparkles size={17} />}
              {busy ? "Building your lesson…" : lesson ? "Rebuild my lesson" : "Create my lesson"}
            </button>
          </div>

          <div className="relative mt-6 grid gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface2/50 p-4">
              <p className="text-xs font-semibold text-muted">Mistakes analysed</p>
              <p className="mt-1 text-2xl font-extrabold">{evidence.corrections.length}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface2/50 p-4">
              <p className="text-xs font-semibold text-muted">Words due today</p>
              <p className="mt-1 text-2xl font-extrabold">{evidence.dueWords.length}</p>
            </div>
            <div className="rounded-2xl border border-border bg-surface2/50 p-4">
              <p className="text-xs font-semibold text-muted">Focus areas</p>
              <p className="mt-1 text-sm font-bold">{evidence.categories.length ? evidence.categories.join(", ") : "Discover on first lesson"}</p>
            </div>
          </div>
        </section>

        {error && (
          <div className="rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm text-accent">{error}</div>
        )}

        {!lesson && !busy && (
          <section className="card p-8 text-center">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand/10 text-brand"><Target size={24} /></div>
            <p className="mt-4 font-bold">No lesson yet</p>
            <p className="mt-1 text-sm text-muted">Tap “Create my lesson” to get a personalized practice session.</p>
          </section>
        )}

        {lesson && (
          <section className="space-y-5">
            <div className="card p-6">
              <p className="text-xs font-bold uppercase tracking-wider text-brand">Personal lesson</p>
              <h2 className="mt-1 text-2xl font-extrabold">{lesson.title}</h2>
              <p className="mt-2 flex items-center gap-2 text-sm font-semibold"><Target size={15} className="text-brand" /> {lesson.focus}</p>
              <p className="mt-2 text-sm text-muted" dir="rtl">{lesson.explanationAr}</p>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              {lesson.drills.map((drill, index) => (
                <div key={index} className="card flex flex-col p-5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted">Drill {index + 1}</span>
                    <button
                      type="button"
                      className="btn btn-ghost !px-2 !py-1 text-xs"
                      onClick={() => speak(drill.example, state.profile.speakingRate)}
                      title="Listen to example"
                    >
                      <Volume2 size={14} /> Listen
                    </button>
                  </div>
                  <p className="mt-3 text-sm font-semibold leading-relaxed">{drill.prompt}</p>
                  <p className="mt-2 text-xs text-muted" dir="rtl">{drill.hintAr}</p>
                  <button
                    type="button"
                    className={cn("btn mt-4 w-full text-xs", revealed[index] ? "btn-ghost" : "btn-primary")}
                    onClick={() => setRevealed((prev) => ({ ...prev, [index]: !prev[index] }))}
                  >
                    {revealed[index] ? <><Check size={14} /> Hide model answer</> : "Show model answer"}
                  </button>
                  {revealed[index] && (
                    <p className="mt-3 rounded-xl border border-success/25 bg-success/10 p-3 text-sm font-medium text-success">
                      {drill.example}
                    </p>
                  )}
                </div>
              ))}
            </div>

            <div className="card flex flex-wrap items-center justify-between gap-4 p-6">
              <div className="max-w-xl">
                <p className="text-xs font-bold uppercase tracking-wider text-cyanx">Speaking challenge</p>
                <p className="mt-1 text-base font-semibold">{lesson.challenge}</p>
                <p className="mt-1 text-xs text-muted" dir="rtl">{lesson.followUp}</p>
              </div>
              <Link href="/speak" className="btn btn-primary !px-5 !py-3"><Mic size={17} /> Practise with Nora <ArrowRight size={15} /></Link>
            </div>
          </section>
        )}
      </div>
    </ProfileGate>
  );
}
