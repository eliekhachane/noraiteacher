"use client";

import { useState } from "react";
import { Award, BarChart3, Loader2, Sparkles, TrendingUp } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { saveProfile, useStore } from "@/lib/store";
import { CEFR_LEVELS } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Assessment {
  level: string;
  confidence: string;
  strengths: string[];
  weaknesses: string[];
  recommendedPlan: string[];
  summaryAr: string;
}

export default function ProgressPage() {
  const state = useStore();
  const [assessment, setAssessment] = useState<Assessment | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const days = Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setDate(date.getDate() - (6 - index));
    const key = date.toISOString().slice(0, 10);
    return {
      key,
      label: date.toLocaleDateString(undefined, { weekday: "short" }).slice(0, 2),
      minutes: state.progress.find((item) => item.date === key)?.practiceMinutes ?? 0,
    };
  });
  const max = Math.max(10, ...days.map((day) => day.minutes));
  const totalMinutes = state.progress.reduce((sum, item) => sum + item.practiceMinutes, 0);
  const totalMistakes = state.progress.reduce((sum, item) => sum + item.mistakesCorrected, 0);
  const totalMessages = state.progress.reduce((sum, item) => sum + item.messagesSpoken, 0);
  const pronunciationScores = state.progress.filter((item) => item.pronunciationScore > 0);
  const avgPronunciation = pronunciationScores.length
    ? Math.round(pronunciationScores.reduce((sum, item) => sum + item.pronunciationScore, 0) / pronunciationScores.length)
    : 0;
  const userSamples = state.conversations
    .flatMap((conversation) => conversation.messages)
    .filter((message) => message.role === "user")
    .map((message) => message.text);

  async function assess() {
    if (userSamples.length < 3) {
      setError("Speak at least a few sentences in the voice room first, then take the assessment.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "assess", profile: state.profile, input: userSamples }),
      });
      const data = (await response.json()) as { result?: Assessment; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Assessment unavailable");
      setAssessment(data.result ?? null);
      if (data.result && CEFR_LEVELS.includes(data.result.level as (typeof CEFR_LEVELS)[number])) {
        saveProfile({ level: data.result.level as (typeof state.profile.level) });
      }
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
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">My Progress</h1>
          <p className="mt-1 text-sm text-muted">Everything here comes from your real practice — not estimates.</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
          <Stat label="Total practice" value={`${Math.floor(totalMinutes / 60)}h ${totalMinutes % 60}m`} icon={TrendingUp} />
          <Stat label="Words learned" value={String(state.vocabulary.length)} icon={Sparkles} />
          <Stat label="Mistakes fixed" value={String(totalMistakes)} icon={Award} />
          <Stat label="Sentences spoken" value={String(totalMessages)} icon={BarChart3} />
          <Stat label="Pronunciation" value={avgPronunciation ? `${avgPronunciation}/100` : "—"} icon={Award} />
        </div>

        <section className="card p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold">Practice time · last 7 days</h2>
              <p className="text-xs text-muted">Target: {state.profile.dailyGoalMinutes} minutes per day</p>
            </div>
            <span className="chip">{state.profile.level}</span>
          </div>
          <div className="mt-6 flex h-48 items-end gap-3">
            {days.map((day) => (
              <div key={day.key} className="flex flex-1 flex-col items-center gap-2">
                <span className="text-[10px] font-semibold text-muted">{day.minutes || ""}</span>
                <div className="flex w-full flex-1 items-end">
                  <div
                    className={cn(
                      "w-full rounded-t-lg transition-all",
                      day.minutes >= state.profile.dailyGoalMinutes
                        ? "bg-gradient-to-t from-brand to-cyanx"
                        : "bg-brand/35",
                    )}
                    style={{ height: `${Math.max(3, (day.minutes / max) * 100)}%` }}
                    title={`${day.minutes} minutes`}
                  />
                </div>
                <span className="text-[11px] font-semibold text-muted">{day.label}</span>
              </div>
            ))}
          </div>
        </section>

        <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
          <section className="card p-6">
            <h2 className="text-base font-bold">CEFR level</h2>
            <p className="mt-2 text-sm text-muted">
              You are currently working at <strong className="text-brand">{state.profile.level}</strong>.
              Levels progress from A1 (beginner) to C2 (mastery).
            </p>
            <div className="mt-5 flex gap-1.5">
              {CEFR_LEVELS.map((level) => (
                <div
                  key={level}
                  className={cn(
                    "h-2 flex-1 rounded-full",
                    CEFR_LEVELS.indexOf(level) <= CEFR_LEVELS.indexOf(state.profile.level)
                      ? "bg-gradient-to-r from-brand to-cyanx"
                      : "bg-surface2",
                  )}
                />
              ))}
            </div>
            <div className="mt-2 flex justify-between text-[10px] text-muted">
              <span>A1</span><span>C2</span>
            </div>
            <p className="mt-6 text-xs text-muted">Recommended split: 40% conversation, 20% corrections, 20% vocabulary, 20% pronunciation.</p>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold">AI level assessment</h2>
            <p className="mt-2 text-xs text-muted">Nora evaluates your real spoken sentences and builds a personal plan.</p>
            <button className="btn btn-primary mt-4" onClick={assess} disabled={busy || userSamples.length < 3}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
              Assess my level
            </button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
            {assessment && (
              <div className="mt-5 space-y-3 text-sm">
                <p className="rounded-xl border border-brand/25 bg-brand/10 p-3">
                  Level <strong className="text-brand">{assessment.level}</strong> · {assessment.confidence}
                </p>
                <p className="text-xs text-muted" dir="rtl">{assessment.summaryAr}</p>
                <div>
                  <p className="label">Strengths</p>
                  <p className="text-muted">{assessment.strengths.join(", ")}</p>
                </div>
                <div>
                  <p className="label">Focus areas</p>
                  <p className="text-muted">{assessment.weaknesses.join(", ")}</p>
                </div>
                <div>
                  <p className="label">Your plan</p>
                  <ol className="list-inside list-decimal space-y-1 text-muted">
                    {assessment.recommendedPlan.map((step, index) => <li key={index}>{step}</li>)}
                  </ol>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}

function Stat({ label, value, icon: Icon }: { label: string; value: string; icon: React.ComponentType<{ size?: number }> }) {
  return (
    <div className="card flex items-center gap-3 p-4">
      <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand/10 text-brand"><Icon size={18} /></div>
      <div>
        <p className="text-lg font-extrabold">{value}</p>
        <p className="text-[11px] text-muted">{label}</p>
      </div>
    </div>
  );
}
