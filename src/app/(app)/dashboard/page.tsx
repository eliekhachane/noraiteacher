"use client";

import Link from "next/link";
import { ArrowRight, MessageCircle, Mic, Clapperboard, BookOpen, Library, Sparkles, Flame, CheckCircle2, TrendingUp } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { todayKey } from "@/lib/utils";

const MODES = [
  { href: "/speak", title: "Call Mode", desc: "Talk with Nora by voice", icon: Mic, accent: "bg-brand/12 text-brand" },
  { href: "/practice", title: "Chat Mode", desc: "Practice by texting", icon: MessageCircle, accent: "bg-emerald-500/12 text-emerald-500" },
  { href: "/simulations", title: "Roleplays", desc: "Real-life situations", icon: Clapperboard, accent: "bg-orange-500/12 text-orange-500" },
  { href: "/grammar", title: "Grammar", desc: "Fix your mistakes", icon: BookOpen, accent: "bg-amber-500/12 text-amber-500" },
  { href: "/vocabulary", title: "Words", desc: "Build vocabulary", icon: Library, accent: "bg-sky-500/12 text-sky-500" },
  { href: "/progress", title: "Progress", desc: "See your growth", icon: TrendingUp, accent: "bg-violet-500/12 text-violet-500" },
];

function streakDays(dates: string[]): number {
  const unique = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  for (;;) { if (!unique.has(todayKey(cursor))) break; streak += 1; cursor.setDate(cursor.getDate() - 1); }
  return streak;
}

export default function DashboardPage() {
  const state = useStore();
  const today = todayKey();
  const progress = state.progress.find((item) => item.date === today);
  const streak = streakDays(state.progress.map((p) => p.date));
  const minutes = progress?.practiceMinutes ?? 0;
  const goal = state.profile.dailyGoalMinutes || 30;
  const percent = Math.min(100, Math.round((minutes / goal) * 100));
  const totalWords = state.vocabulary.length;
  const totalMessages = state.progress.reduce((s, p) => s + p.messagesSpoken, 0);

  return (
    <ProfileGate>
      <div className="space-y-6">
        <section className="card relative overflow-hidden p-6 sm:p-10">
          <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-brand/20 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-10 left-10 h-40 w-40 rounded-full bg-cyanx/15 blur-3xl" />
          <div className="relative max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-brand/10 px-3 py-1 text-xs font-bold text-brand">
              <Sparkles size={14} /> Your personal AI English teacher
            </p>
            <h1 className="mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl">
              Learn English with <span className="gradient-text">Nora</span>
            </h1>
            <p className="mt-4 max-w-2xl text-base text-muted">
              The fun and effective way to improve your English. Talk with Nora, get instant feedback, practice real-life situations, and track your progress.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link href="/speak" className="btn btn-primary !px-6 !py-3"><Mic size={18} /> Start Call Mode</Link>
              <Link href="/practice" className="btn btn-ghost !px-6 !py-3"><MessageCircle size={18} /> Try Chat Mode</Link>
            </div>
            <div className="mt-6 flex flex-wrap gap-4 text-sm text-muted">
              <span className="inline-flex items-center gap-2"><Flame size={16} className="text-warning" /> {streak} day streak</span>
              <span className="inline-flex items-center gap-2"><CheckCircle2 size={16} className="text-success" /> {totalMessages} messages spoken</span>
              <span className="inline-flex items-center gap-2"><Library size={16} className="text-brand" /> {totalWords} words saved</span>
            </div>
          </div>
        </section>

        <section>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-xl font-extrabold">Choose a mode</h2>
              <p className="text-sm text-muted">Pick how you want to learn today.</p>
            </div>
            <Link href="/modes" className="text-sm font-semibold text-brand">See all</Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {MODES.map((mode) => {
              const Icon = mode.icon;
              return (
                <Link key={mode.title} href={mode.href} className="card group flex items-center gap-4 p-5 transition hover:-translate-y-1 hover:border-brand/40">
                  <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${mode.accent}`}><Icon size={24} /></div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-bold">{mode.title}</p>
                    <p className="text-sm text-muted">{mode.desc}</p>
                  </div>
                  <ArrowRight size={18} className="text-muted transition group-hover:text-brand" />
                </Link>
              );
            })}
          </div>
        </section>

        <section className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <div className="card p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Daily goal</h2>
                <p className="text-xs text-muted">A little every day builds real fluency.</p>
              </div>
              <span className="text-sm font-bold text-brand">{percent}%</span>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface2">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-cyanx" style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-3 text-sm text-muted">{minutes} / {goal} minutes today</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-3">
              <Link href="/speak" className="rounded-2xl border border-border bg-surface2/50 p-4 hover:border-brand/40"><p className="font-semibold">🎙️ Speak</p><p className="mt-1 text-xs text-muted">10 min conversation</p></Link>
              <Link href="/grammar" className="rounded-2xl border border-border bg-surface2/50 p-4 hover:border-brand/40"><p className="font-semibold">✍️ Fix</p><p className="mt-1 text-xs text-muted">Correct mistakes</p></Link>
              <Link href="/vocabulary" className="rounded-2xl border border-border bg-surface2/50 p-4 hover:border-brand/40"><p className="font-semibold">📚 Learn</p><p className="mt-1 text-xs text-muted">New words</p></Link>
            </div>
          </div>
          <div className="card p-6">
            <h2 className="text-base font-bold">Why Nora feels different</h2>
            <div className="mt-4 space-y-4 text-sm">
              <div><p className="font-semibold">Immersive conversations</p><p className="text-muted">Practice real speaking, not just quizzes.</p></div>
              <div><p className="font-semibold">Real-time feedback</p><p className="text-muted">Get corrections, natural alternatives, and Arabic explanations.</p></div>
              <div><p className="font-semibold">Personalized to you</p><p className="text-muted">Nora adapts to your level, goals, and mistakes.</p></div>
            </div>
          </div>
        </section>
      </div>
    </ProfileGate>
  );
}
