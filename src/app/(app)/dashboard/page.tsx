"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Flame,
  Mic,
  Sparkles,
  Target,
  TrendingUp,
  Library,
} from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { todayKey } from "@/lib/utils";

const QUICK = [
  { href: "/speak", label: "Speak with Nora", hint: "Real-time voice", icon: Mic, primary: true },
  { href: "/grammar", label: "Fix a sentence", hint: "Instant corrections", icon: CheckCircle2 },
  { href: "/vocabulary", label: "Learn a word", hint: "Bilingual + examples", icon: Library },
  { href: "/pronunciation", label: "Pronunciation drill", hint: "Stress & rhythm", icon: BookOpen },
];

export default function DashboardPage() {
  const state = useStore();
  const today = todayKey();
  const progress = state.progress.find((item) => item.date === today);
  const streak = state.progress.length;
  const minutes = progress?.practiceMinutes ?? 0;
  const goal = state.profile.dailyGoalMinutes;
  const percent = Math.min(100, Math.round((minutes / goal) * 100));
  const recent = state.conversations.slice(0, 4);

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div className="card relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
                Welcome back, {state.profile.displayName}
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Your English is <span className="gradient-text">getting stronger</span>.
              </h1>
              <p className="mt-3 max-w-xl text-sm text-muted">
                Press the microphone and speak. Nora will listen in English or Arabic, correct you gently, and keep the conversation going.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/speak" className="btn btn-primary">
                  <Mic size={17} /> Start voice session
                </Link>
                <Link href="/progress" className="btn btn-ghost">
                  <TrendingUp size={17} /> View progress
                </Link>
              </div>
            </div>
            <div className="flex gap-3 sm:flex-col">
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="text-3xl font-extrabold text-brand">{state.profile.level}</p>
                <p className="text-[11px] text-muted">Current level</p>
              </div>
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="flex items-center justify-center gap-1 text-3xl font-extrabold text-warning">
                  <Flame size={24} /> {streak}
                </p>
                <p className="text-[11px] text-muted">Active days</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Target} label="Practice today" value={`${minutes} / ${goal} min`} tone="brand" />
          <Stat icon={Sparkles} label="Words learned" value={String(state.vocabulary.length)} tone="cyan" />
          <Stat icon={CheckCircle2} label="Mistakes corrected" value={String(progress?.mistakesCorrected ?? 0)} tone="warning" />
          <Stat icon={TrendingUp} label="Messages spoken" value={String(progress?.messagesSpoken ?? 0)} tone="success" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Today&apos;s 30-minute plan</h2>
                <p className="text-xs text-muted">Conversation · corrections · vocabulary · pronunciation</p>
              </div>
              <span className="text-sm font-bold text-brand">{percent}%</span>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface2">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-cyanx transition-all" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {QUICK.map((item) => {
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 ${
                      item.primary
                        ? "border-brand/40 bg-brand/10"
                        : "border-border bg-surface2/50 hover:border-brand/40"
                    }`}
                  >
                    <div className={`grid h-10 w-10 place-items-center rounded-xl ${item.primary ? "bg-brand text-white" : "bg-surface text-brand"}`}>
                      <Icon size={19} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold">{item.label}</p>
                      <p className="text-[11px] text-muted">{item.hint}</p>
                    </div>
                    <ArrowRight size={16} className="text-muted" />
                  </Link>
                );
              })}
            </div>
          </section>

          <section className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Recent conversations</h2>
              <Link href="/history" className="text-xs font-semibold text-brand">See all</Link>
            </div>
            {recent.length === 0 ? (
              <div className="mt-6 grid place-items-center text-center">
                <div>
                  <Mic size={26} className="mx-auto text-muted" />
                  <p className="mt-3 text-sm font-medium">No sessions yet</p>
                  <p className="mt-1 text-xs text-muted">Your first conversation starts with one tap.</p>
                </div>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                {recent.map((conversation) => (
                  <Link
                    key={conversation.id}
                    href="/history"
                    className="flex items-center justify-between rounded-xl border border-border bg-surface2/50 p-3 hover:border-brand/40"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold capitalize">{conversation.title}</p>
                      <p className="text-[11px] text-muted">
                        {new Date(conversation.startedAt).toLocaleDateString()} · {conversation.messageCount} messages
                      </p>
                    </div>
                    <span className="chip">{conversation.level}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
  tone,
}: {
  icon: React.ComponentType<{ size?: number }>;
  label: string;
  value: string;
  tone: "brand" | "cyan" | "warning" | "success";
}) {
  const colors = {
    brand: "text-brand bg-brand/10",
    cyan: "text-cyanx bg-cyanx/10",
    warning: "text-warning bg-warning/10",
    success: "text-success bg-success/10",
  }[tone];
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`grid h-11 w-11 place-items-center rounded-xl ${colors}`}>
        <Icon size={20} />
      </div>
      <div>
        <p className="text-xl font-extrabold">{value}</p>
        <p className="text-[11px] text-muted">{label}</p>
      </div>
    </div>
  );
}
