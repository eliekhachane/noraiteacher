"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useStore, saveProfile } from "@/lib/store";
import { CEFR_LEVELS, type CEFRLevel, type CorrectionMode } from "@/lib/types";

export function Onboarding() {
  const router = useRouter();
  const { profile } = useStore();
  const [name, setName] = useState(profile.displayName);
  const [level, setLevel] = useState<CEFRLevel>(profile.level);
  const [mode, setMode] = useState<CorrectionMode>(profile.correctionMode);
  const [goals, setGoals] = useState(profile.goals.join(", "));

  function finish() {
    saveProfile({
      displayName: name.trim() || "Learner",
      level,
      correctionMode: mode,
      goals: goals.split(",").map((item) => item.trim()).filter(Boolean),
      onboarded: true,
    });
    router.push("/speak");
  }

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-2xl">
        <div className="mb-8 text-center">
          <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand to-cyanx text-white shadow-xl">
            <Sparkles size={26} />
          </div>
          <h1 className="mt-5 text-3xl font-extrabold tracking-tight sm:text-4xl">
            Let&apos;s build <span className="gradient-text">your English teacher</span>
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm text-muted">
            A few details help Nora adapt to your level, correct you the way you prefer, and remember your progress.
          </p>
        </div>

        <div className="card space-y-6 p-6 sm:p-8">
          <div>
            <label className="label" htmlFor="name">What should Nora call you?</label>
            <input id="name" className="input" value={name} onChange={(event) => setName(event.target.value)} placeholder="Your name" />
          </div>

          <div>
            <p className="label">Your current English level (CEFR)</p>
            <div className="flex flex-wrap gap-2">
              {CEFR_LEVELS.map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setLevel(item)}
                  className={cnLevel(item === level)}
                >
                  {item}
                </button>
              ))}
            </div>
            <p className="mt-2 text-xs text-muted">
              Not sure? Choose A2 — you can take a real assessment in the Progress section later.
            </p>
          </div>

          <div>
            <p className="label">How should Nora correct you?</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {(["gentle", "normal", "intensive"] as CorrectionMode[]).map((item) => (
                <button key={item} type="button" onClick={() => setMode(item)} className={cnLevel(item === mode, true)}>
                  <span className="capitalize">{item}</span>
                  <span className="mt-1 block text-[11px] font-normal text-muted">
                    {item === "gentle"
                      ? "Only big errors"
                      : item === "normal"
                        ? "Natural balance"
                        : "Correct everything"}
                  </span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="label" htmlFor="goals">Your goals (comma separated)</label>
            <input id="goals" className="input" value={goals} onChange={(event) => setGoals(event.target.value)} />
          </div>

          <button type="button" onClick={finish} className="btn btn-primary w-full py-3 text-base">
            Start speaking with Nora <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </div>
  );
}

function cnLevel(active: boolean, block = false) {
  return [
    "rounded-xl border px-3 py-2 text-sm font-semibold transition",
    block ? "text-left" : "",
    active
      ? "border-brand bg-brand/15 text-brand"
      : "border-border bg-surface2 text-muted hover:border-brand/50",
  ].join(" ");
}
