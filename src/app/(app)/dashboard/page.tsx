"use client";

import Link from "next/link";
import { ArrowRight, MessageCircle, Mic, Clapperboard, BookOpen, Library, Sparkles, Flame, CheckCircle2, TrendingUp } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { cn, todayKey } from "@/lib/utils";

const MODES = [
  { href: "/speak", title: "Call Mode", desc: "Talk with Nora by voice", icon: Mic, accent: "bg-brand/12 text-brand" },
  { href: "/for-you", title: "Made for You", desc: "Lessons from your mistakes", icon: Sparkles, accent: "bg-pink-500/12 text-pink-500" },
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
          <div className="pointer-events-none absolute -right-16 -top-16 h-64 w-64 rounded-full bg-brand/25 blur-3xl" />
          <div className="pointer-events-none absolute -bottom-10 left-10 h-44 w-44 rounded-full bg-cyanx/20 blur-3xl" />
          <div className="pointer-events-none absolute right-1/3 top-0 h-40 w-40 rounded-full bg-pink-500/10 blur-3xl" />
          <div className="relative max-w-3xl">
            <p className="inline-flex items-center gap-2 rounded-full border border-brand/25 bg-gradient-to-r from-brand/10 via-violet-500/10 to-cyanx/10 px-3 py-1 text-xs font-bold text-brand">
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
                <Link key={mode.title} href={mode.href} className="card group flex items-center gap-4 p-5 transition duration-200 hover:-translate-y-1 hover:border-brand/40 hover:shadow-[0_16px_40px_-18px_rgba(99,102,241,0.45)]">
                  <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${mode.accent} ring-1 ring-white/40 dark:ring-white/5`}><Icon size={24} /></div>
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
            <p className="text-xs font-bold uppercase tracking-wider text-brand">Your daily path</p>
            <h2 className="mt-1 text-base font-bold">Learn · Practise · Apply</h2>
            <p className="mt-1 text-xs text-muted">Three small steps that turn new phrases into real speech.</p>
            <div className="mt-4 space-y-3">
              {[
                { step: "1", title: "Learn", desc: "Pick up natural phrases", href: "/vocabulary", done: (state.vocabulary.some((v) => v.createdAt >= new Date(today + "T00:00:00").getTime())) },
                { step: "2", title: "Practise", desc: "Drill your weak spots", href: "/for-you", done: percent >= 50 },
                { step: "3", title: "Apply", desc: "Speak with Nora", href: "/speak", done: (progress?.messagesSpoken ?? 0) > 0 },
              ].map((item) => (
                <Link key={item.step} href={item.href} className="flex items-center gap-3 rounded-2xl border border-border bg-surface2/50 p-3 transition hover:border-brand/40">
                  <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-xl text-xs font-bold", item.done ? "bg-success/15 text-success" : "bg-brand/15 text-brand")}>
                    {item.done ? <CheckCircle2 size={16} /> : item.step}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold">{item.title}</p>
                    <p className="text-xs text-muted">{item.desc}</p>
                  </div>
                  <ArrowRight size={15} className="text-muted" />
                </Link>
              ))}
            </div>
          </div>
        </section>
      </div>
    </ProfileGate>
  );
}
