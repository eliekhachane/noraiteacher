"use client";

import Link from "next/link";
import { BookOpen, Camera, Clapperboard, Flame, MessageCircle, MessagesSquare, Mic, PenLine, Sparkles, Swords, Target, UserRound, BookText, AudioLines, Library } from "lucide-react";

const MODES = [
  { href: "/speak", title: "Call Mode", desc: "Voice call with Nora. Speak naturally and get real-time coaching.", icon: Mic, color: "from-brand to-cyanx" },
  { href: "/for-you", title: "Made for You", desc: "A personal lesson built from your real mistakes and words due for review.", icon: Target, color: "from-pink-500 to-violet-500" },
  { href: "/practice", title: "Chat Mode", desc: "Text chat with Nora for quick practice and corrections.", icon: MessageCircle, color: "from-emerald-500 to-teal-500" },
  { href: "/simulations", title: "Roleplays", desc: "Practice real-life situations like interviews, travel, and meetings.", icon: Clapperboard, color: "from-orange-500 to-rose-500" },
  { href: "/characters", title: "Characters", desc: "Talk with different AI characters and personalities.", icon: UserRound, color: "from-fuchsia-500 to-pink-500" },
  { href: "/debate", title: "Debate Mode", desc: "Defend your opinion and sharpen your English thinking.", icon: Swords, color: "from-red-500 to-orange-500" },
  { href: "/dialogue", title: "Dialogue Mode", desc: "Step-by-step guided conversations for everyday situations.", icon: MessagesSquare, color: "from-blue-500 to-indigo-500" },
  { href: "/photo-mode", title: "Photo Mode", desc: "Describe scenes and get language feedback.", icon: Camera, color: "from-cyan-500 to-sky-500" },
  { href: "/speaking-academy", title: "Sentence Mode", desc: "Practice speaking with guided prompts and instant feedback.", icon: PenLine, color: "from-violet-500 to-fuchsia-500" },
  { href: "/vocabulary", title: "Word Mode", desc: "Learn useful words with meaning, Arabic translation, and examples.", icon: Library, color: "from-sky-500 to-blue-600" },
  { href: "/grammar", title: "Grammar", desc: "Fix mistakes with clear explanations and better alternatives.", icon: BookOpen, color: "from-amber-500 to-orange-500" },
  { href: "/reading", title: "Reading", desc: "Read short passages and understand them with AI help.", icon: BookText, color: "from-lime-500 to-emerald-500" },
  { href: "/pronunciation", title: "Pronunciation", desc: "Practice difficult sounds, rhythm, and natural pronunciation.", icon: AudioLines, color: "from-pink-500 to-rose-500" },
  { href: "/progress", title: "Progress", desc: "Track your level, streak, vocabulary, and learning history.", icon: Flame, color: "from-slate-600 to-slate-800" },
];

export default function ModesPage() {
  return (
    <div className="space-y-6">
      <div>
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Learn with Nora</p>
        <h1 className="mt-2 text-3xl font-extrabold tracking-tight sm:text-4xl">Choose a learning mode</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted">Practice English the way you like: calls, chat, roleplays, characters, debates, photo descriptions, and more.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <Link key={mode.title} href={mode.href} className="card group overflow-hidden p-5 transition hover:-translate-y-1 hover:shadow-xl">
              <div className={`grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br ${mode.color} text-white shadow-lg`}>
                <Icon size={22} />
              </div>
              <h2 className="mt-4 text-lg font-bold">{mode.title}</h2>
              <p className="mt-2 text-sm leading-relaxed text-muted">{mode.desc}</p>
              <p className="mt-4 text-sm font-semibold text-brand">Start →</p>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
