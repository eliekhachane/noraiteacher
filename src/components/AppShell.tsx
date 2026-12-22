"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  AudioLines,
  BookOpen,
  BookText,
  ChevronRight,
  Clapperboard,
  Flame,
  Headphones,
  History,
  LayoutDashboard,
  Library,
  Menu,
  MessageCircle,
  Mic,
  PenLine,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import { useEffect, useState } from "react";
import { ThemeToggle } from "./ThemeToggle";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { todayKey } from "@/lib/utils";

const NAV = [
  {
    heading: "Start",
    items: [
      { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
      { href: "/speak", label: "Nora Live", icon: Mic, highlight: true },
      { href: "/for-you", label: "Made for You", icon: Target },
      { href: "/modes", label: "Learning Modes", icon: Sparkles },
      { href: "/practice", label: "Chat Mode", icon: MessageCircle },
    ],
  },
  {
    heading: "Modes",
    items: [
      { href: "/simulations", label: "Roleplays", icon: Clapperboard },
      { href: "/characters", label: "Characters", icon: MessageCircle },
      { href: "/debate", label: "Debate", icon: PenLine },
      { href: "/dialogue", label: "Dialogue", icon: BookText },
      { href: "/photo-mode", label: "Photo Mode", icon: AudioLines },
    ],
  },
  {
    heading: "Academy",
    items: [
      { href: "/pronunciation", label: "Pronunciation Coach", icon: AudioLines },
      { href: "/grammar", label: "Grammar Academy", icon: BookOpen },
      { href: "/vocabulary", label: "Vocabulary Builder", icon: Library },
      { href: "/listening", label: "Listening Academy", icon: Headphones },
      { href: "/reading", label: "Reading Academy", icon: BookText },
      { href: "/writing", label: "Writing Academy", icon: PenLine },
      { href: "/speaking-academy", label: "Speaking Practice", icon: Mic },
    ],
  },
  {
    heading: "Insights",
    items: [
      { href: "/progress", label: "My Learning Progress", icon: TrendingUp },
      { href: "/history", label: "Learning History", icon: History },
      { href: "/settings", label: "Profile and Settings", icon: Settings },
    ],
  },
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

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [modelProgress, setModelProgress] = useState<{ text: string; progress: number } | null>(null);
  const state = useStore();

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ text: string; progress: number }>).detail;
      if (!detail || detail.progress >= 1) {
        setModelProgress(null);
        return;
      }
      setModelProgress(detail);
    };
    window.addEventListener("ai-model-progress", handler);
    return () => window.removeEventListener("ai-model-progress", handler);
  }, []);
  const streak = streakDays(state.progress.map((item) => item.date));
  const current = NAV.flatMap((group) => group.items).find((item) => item.href === pathname);

  const sidebar = (
    <div className="flex h-full flex-col gap-6 p-4">
      <Link href="/dashboard" className="flex items-center gap-3 px-2 pt-2" onClick={() => setMenuOpen(false)}>
        <div className="grid h-11 w-11 place-items-center rounded-2xl bg-gradient-to-br from-brand to-cyanx text-white shadow-lg">
          <Sparkles size={22} />
        </div>
        <div>
          <p className="text-base font-extrabold tracking-tight">Nora</p>
          <p className="text-[11px] text-muted">AI English Teacher</p>
        </div>
      </Link>

      <nav className="flex-1 space-y-6 overflow-y-auto pr-1">
        {NAV.map((group) => (
          <div key={group.heading}>
            <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-muted">
              {group.heading}
            </p>
            <div className="space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href;
                const Icon = item.icon;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={() => setMenuOpen(false)}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                      active
                        ? "bg-gradient-to-r from-brand/18 to-cyanx/10 text-foreground shadow-inner"
                        : "text-muted hover:bg-surface2 hover:text-foreground",
                    )}
                  >
                    <Icon size={18} className={active ? "text-brand" : ""} />
                    <span className="flex-1">{item.label}</span>
                    {item.highlight && (
                      <span className="rounded-full bg-gradient-to-r from-brand/20 to-cyanx/20 px-2 py-0.5 text-[10px] font-bold text-brand ring-1 ring-brand/20">
                        LIVE
                      </span>
                    )}
                    {active && <ChevronRight size={14} className="text-brand" />}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <Link
        href="/speak"
        onClick={() => setMenuOpen(false)}
        className="btn btn-primary w-full"
      >
        <Mic size={17} /> Start speaking
      </Link>
    </div>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-border bg-surface lg:block">
        {sidebar}
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            aria-label="Close menu"
            className="absolute inset-0 bg-black/50"
            onClick={() => setMenuOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-border bg-surface">
            {sidebar}
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-border bg-background/85 px-4 py-3 backdrop-blur-xl sm:px-6">
          <button className="btn btn-ghost h-10 w-10 !px-0 lg:hidden" onClick={() => setMenuOpen(true)} aria-label="Open menu">
            <Menu size={19} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold sm:text-base">{current?.label ?? "Nora"}</p>
            <p className="hidden text-[11px] text-muted sm:block">Your personal English fluency lab</p>
          </div>
          <div className="chip hidden sm:inline-flex">
            <Flame size={14} className="text-warning" /> {streak} day streak
          </div>
          <div className="chip">{state.profile.level}</div>
          <ThemeToggle />
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 sm:py-8">{children}</main>
        {modelProgress && (
          <div className="fixed bottom-5 left-1/2 z-40 w-[min(92vw,30rem)] -translate-x-1/2 rounded-2xl border border-brand/30 bg-surface p-4 shadow-2xl">
            <div className="flex items-center justify-between text-xs font-semibold">
              <span>Loading your AI teacher.</span>
              <span>{Math.round(modelProgress.progress * 100)}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand to-cyanx transition-all"
                style={{ width: `${Math.max(3, modelProgress.progress * 100)}%` }}
              />
            </div>
            <p className="mt-2 truncate text-[10px] text-muted">{modelProgress.text}</p>
          </div>
        )}
      </div>
    </div>
  );
}
