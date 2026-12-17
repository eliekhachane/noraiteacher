"use client";

import Link from "next/link";
import {
  ArrowRight,
  BookOpen,
  Brain,
  CalendarCheck,
  CheckCircle2,
  Flame,
  Headphones,
  Mic,
  PenLine,
  Sparkles,
  Target,
  Trophy,
  TrendingUp,
  Library,
} from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { todayKey } from "@/lib/utils";

const QUICK = [
  { href: "/speak", label: "Nora Live", hint: "Voice conversation", icon: Mic, primary: true },
  { href: "/grammar", label: "Fix a sentence", hint: "Instant corrections", icon: CheckCircle2 },
  { href: "/vocabulary", label: "Learn a word", hint: "Bilingual + examples", icon: Library },
  { href: "/pronunciation", label: "Pronunciation drill", hint: "Stress & rhythm", icon: BookOpen },
];

function streakDays(dates: string[]): number {
  const unique = new Set(dates);
  let streak = 0;
  const cursor = new Date();
  for (;;) {
    if (!unique.has(todayKey(cursor))) break;
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

function levelIndex(level: string) {
  return ["A1","A2","B1","B2","C1","C2"].indexOf(level);
}

export default function DashboardPage() {
  const state = useStore();
  const today = todayKey();
  const progress = state.progress.find((item) => item.date === today);
  const streak = streakDays(state.progress.map((p) => p.date));
  const minutes = progress?.practiceMinutes ?? 0;
  const goal = state.profile.dailyGoalMinutes || 30;
  const percent = Math.min(100, Math.round((minutes / goal) * 100));
  const recent = state.conversations.slice(0, 4);
  const totalWords = state.vocabulary.length;
  const totalMessages = state.progress.reduce((s, p) => s + p.messagesSpoken, 0);
  const totalMistakes = state.progress.reduce((s, p) => s + p.mistakesCorrected, 0);
  const totalMinutes = state.progress.reduce((s, p) => s + p.practiceMinutes, 0);
  const xp = totalMinutes * 10 + totalWords * 5 + totalMessages * 2 + totalMistakes * 3;
  const nextLevel = ["A1","A2","B1","B2","C1","C2"][Math.min(5, levelIndex(state.profile.level) + 1)] ?? "C2";
  const levelProgress = Math.min(100, Math.round(((levelIndex(state.profile.level) + 1) / 6) * 100));

  const missions = [
    { label: "Speak with Nora", done: (progress?.messagesSpoken ?? 0) > 0, href: "/speak", mins: 10 },
    { label: "Review a grammar correction", done: (progress?.mistakesCorrected ?? 0) > 0, href: "/grammar", mins: 5 },
    { label: "Learn/review vocabulary", done: totalWords > 0 && (progress?.wordsLearned ?? 0) >= 0, href: "/vocabulary", mins: 5 },
    { label: "Listening practice", done: minutes >= 20, href: "/listening", mins: 5 },
    { label: "Pronunciation drill", done: (progress?.pronunciationScore ?? 0) > 0, href: "/pronunciation", mins: 5 },
  ];
  const missionsDone = missions.filter((m) => m.done).length;

  const skills = [
    { name: "Speaking", value: Math.min(100, totalMessages * 5), href: "/speaking-academy" },
    { name: "Grammar", value: Math.min(100, totalMistakes * 8), href: "/grammar" },
    { name: "Vocabulary", value: Math.min(100, totalWords * 6), href: "/vocabulary" },
    { name: "Listening", value: Math.min(100, totalMinutes * 2), href: "/listening" },
    { name: "Pronunciation", value: Math.min(100, (progress?.pronunciationScore ?? 0)), href: "/pronunciation" },
    { name: "Writing", value: Math.min(100, Math.round(totalMinutes * 1.5)), href: "/writing" },
  ];

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div className="card relative overflow-hidden p-6 sm:p-8">
          <div className="pointer-events-none absolute -right-20 -top-24 h-64 w-64 rounded-full bg-brand/20 blur-3xl" />
          <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand">
                Welcome back, {state.profile.displayName}
              </p>
              <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Your English is <span className="gradient-text">getting stronger</span>.
              </h1>
              <p className="mt-3 max-w-xl text-sm text-muted">
                Nora remembers your goals and mistakes. Press the microphone and start a real conversation in English or Arabic.
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <Link href="/speak" className="btn btn-primary"><Mic size={17} /> Start Nora Live</Link>
                <Link href="/progress" className="btn btn-ghost"><TrendingUp size={17} /> View progress</Link>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-2">
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="text-3xl font-extrabold text-brand">{state.profile.level}</p>
                <p className="text-[11px] text-muted">CEFR level</p>
              </div>
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="flex items-center justify-center gap-1 text-3xl font-extrabold text-warning"><Flame size={24} /> {streak}</p>
                <p className="text-[11px] text-muted">Day streak</p>
              </div>
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="text-3xl font-extrabold text-cyanx">{xp}</p>
                <p className="text-[11px] text-muted">XP</p>
              </div>
              <div className="rounded-2xl border border-border bg-surface2/70 px-5 py-4 text-center">
                <p className="text-3xl font-extrabold text-success">{missionsDone}/{missions.length}</p>
                <p className="text-[11px] text-muted">Missions today</p>
              </div>
            </div>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat icon={Target} label="Practice today" value={`${minutes} / ${goal} min`} tone="brand" />
          <Stat icon={Sparkles} label="Words learned" value={String(totalWords)} tone="cyan" />
          <Stat icon={CheckCircle2} label="Mistakes corrected" value={String(totalMistakes)} tone="warning" />
          <Stat icon={TrendingUp} label="Messages spoken" value={String(totalMessages)} tone="success" />
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-base font-bold">Today&apos;s {goal}-minute plan</h2>
                <p className="text-xs text-muted">Conversation · corrections · vocabulary · listening · pronunciation</p>
              </div>
              <span className="text-sm font-bold text-brand">{percent}%</span>
            </div>
            <div className="mt-4 h-3 overflow-hidden rounded-full bg-surface2">
              <div className="h-full rounded-full bg-gradient-to-r from-brand to-cyanx transition-all" style={{ width: `${percent}%` }} />
            </div>
            <div className="mt-5 space-y-2">
              {missions.map((m) => (
                <Link key={m.label} href={m.href} className="flex items-center justify-between rounded-xl border border-border bg-surface2/40 px-4 py-3 hover:border-brand/40">
                  <div className="flex items-center gap-3">
                    <div className={`grid h-7 w-7 place-items-center rounded-full ${m.done ? "bg-success/15 text-success" : "bg-surface text-muted"}`}>
                      {m.done ? <CheckCircle2 size={16} /> : <CalendarCheck size={15} />}
                    </div>
                    <span className={`text-sm ${m.done ? "text-muted line-through" : "font-medium"}`}>{m.label}</span>
                  </div>
                  <span className="text-xs text-muted">{m.mins} min</span>
                </Link>
              ))}
            </div>
          </section>

          <section className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Nora remembers</h2>
              <Brain size={18} className="text-brand" />
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <div className="rounded-xl border border-border bg-surface2/50 p-3"><p className="text-[11px] text-muted">Goal</p><p className="font-medium">{state.profile.goals?.[0] ?? "Speak more confidently"}</p></div>
              <div className="rounded-xl border border-border bg-surface2/50 p-3"><p className="text-[11px] text-muted">Saved vocabulary</p><p className="font-medium">{totalWords} words ready for review</p></div>
              <div className="rounded-xl border border-border bg-surface2/50 p-3"><p className="text-[11px] text-muted">Recent focus</p><p className="font-medium">{recent[0]?.title ? `Last session: ${recent[0].title}` : "Start a conversation to build memory"}</p></div>
              <div className="rounded-xl border border-border bg-surface2/50 p-3"><p className="text-[11px] text-muted">CEFR path</p><p className="font-medium">{state.profile.level} → {nextLevel}</p>
                <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface"><div className="h-full rounded-full bg-brand" style={{width:`${levelProgress}%`}} /></div>
              </div>
            </div>
          </section>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="card p-6">
            <h2 className="text-base font-bold">Skill progress</h2>
            <p className="text-xs text-muted">Based on your real activity on this device/account.</p>
            <div className="mt-5 space-y-4">
              {skills.map((skill) => (
                <Link key={skill.name} href={skill.href} className="block">
                  <div className="mb-1 flex items-center justify-between text-sm"><span className="font-medium">{skill.name}</span><span className="text-muted">{skill.value}%</span></div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface2"><div className="h-full rounded-full bg-gradient-to-r from-brand to-cyanx" style={{width:`${skill.value}%`}} /></div>
                </Link>
              ))}
            </div>
          </section>

          <section className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Quick actions</h2>
              <Trophy size={18} className="text-warning" />
            </div>
            <div className="mt-4 grid gap-3">
              {QUICK.map((item) => {
                const Icon = item.icon;
                return (
                  <Link key={item.href} href={item.href} className={`flex items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-0.5 ${item.primary ? "border-brand/40 bg-brand/10" : "border-border bg-surface2/50 hover:border-brand/40"}`}>
                    <div className={`grid h-10 w-10 place-items-center rounded-xl ${item.primary ? "bg-brand text-white" : "bg-surface text-brand"}`}><Icon size={19} /></div>
                    <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{item.label}</p><p className="text-[11px] text-muted">{item.hint}</p></div>
                    <ArrowRight size={16} className="text-muted" />
                  </Link>
                );
              })}
            </div>
          </section>
        </div>

        <section className="card p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold">Recent conversations</h2>
            <Link href="/history" className="text-xs font-semibold text-brand">See all</Link>
          </div>
          {recent.length === 0 ? (
            <div className="mt-6 grid place-items-center py-8 text-center">
              <div><Mic size={26} className="mx-auto text-muted" /><p className="mt-3 text-sm font-medium">No sessions yet</p><p className="mt-1 text-xs text-muted">Your first conversation starts with one tap.</p></div>
            </div>
          ) : (
            <div className="mt-4 grid gap-2 sm:grid-cols-2">
              {recent.map((conversation) => (
                <Link key={conversation.id} href="/history" className="flex items-center justify-between rounded-xl border border-border bg-surface2/50 p-3 hover:border-brand/40">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold capitalize">{conversation.title}</p>
                    <p className="text-[11px] text-muted">{new Date(conversation.startedAt).toLocaleDateString()} · {conversation.messageCount} messages</p>
                  </div>
                  <span className="chip">{conversation.level}</span>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </ProfileGate>
  );
}

function Stat({ icon: Icon, label, value, tone }: { icon: React.ComponentType<{ size?: number }>; label: string; value: string; tone: "brand" | "cyan" | "warning" | "success"; }) {
  const colors = { brand: "text-brand bg-brand/10", cyan: "text-cyanx bg-cyanx/10", warning: "text-warning bg-warning/10", success: "text-success bg-success/10" }[tone];
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={`grid h-11 w-11 place-items-center rounded-xl ${colors}`}><Icon size={20} /></div>
      <div><p className="text-xl font-extrabold">{value}</p><p className="text-[11px] text-muted">{label}</p></div>
    </div>
  );
}
