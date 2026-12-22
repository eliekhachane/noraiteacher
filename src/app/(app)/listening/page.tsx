"use client";

import { useRef, useState } from "react";
import { Eye, Headphones, Loader2, Pause, Play, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { askTutor } from "@/lib/tutor-client";
import type { CEFRLevel } from "@/lib/types";
import { cn } from "@/lib/utils";

interface Passage {
  id: string;
  title: string;
  level: CEFRLevel;
  text: string;
}

const PASSAGES: Passage[] = [
  {
    id: "coffee",
    title: "At the coffee shop",
    level: "A2",
    text: "Good morning! What can I get for you today? I'd like a medium latte, please. Would you like that hot or iced? Hot, please. And can you make it with oat milk? Of course. That will be four dollars and fifty cents. Here you go. Thank you, enjoy your day!",
  },
  {
    id: "meeting",
    title: "A Monday stand-up meeting",
    level: "B1",
    text: "Good morning, everyone. Let's quickly go around. I finished the deployment on Friday and the error rate is down. Thanks. My team is still waiting on the vendor response, but we have a workaround. I'll follow up after lunch. On my side, the onboarding flow is ready for review. Great — let's keep it short and take questions offline.",
  },
  {
    id: "interview",
    title: "Job interview opener",
    level: "B2",
    text: "Thanks for coming in. Could you tell me a little about yourself and what draws you to this role? Sure. I've spent the last five years building backend services and leading a small platform team. I'm particularly interested in this position because of the scale and the focus on reliability. That's great. What would you say is your strongest technical skill?",
  },
  {
    id: "tech",
    title: "Servers and broadcast systems",
    level: "C1",
    text: "We migrated the ingest servers to a redundant storage cluster last quarter. The primary benefit is that a single node failure no longer interrupts the live broadcast. However, we still need to monitor latency on the encoding pipeline, especially during peak evening hours. I'd recommend running a failover drill before the next major event.",
  },
];

export default function ListeningPage() {
  const { profile } = useStore();
  const [selected, setSelected] = useState(PASSAGES[0]);
  const [rate, setRate] = useState(profile.speakingRate);
  const [playing, setPlaying] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [questions, setQuestions] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  function play() {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    if (playing) {
      utteranceRef.current = null;
      window.speechSynthesis.cancel();
      setPlaying(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(selected.text);
    utterance.lang = "en-US";
    utterance.rate = rate;
    utteranceRef.current = utterance;
    utterance.onend = () => {
      if (utteranceRef.current === utterance) {
        utteranceRef.current = null;
        setPlaying(false);
      }
    };
    utterance.onerror = utterance.onend;
    window.speechSynthesis.speak(utterance);
    setPlaying(true);
  }

  async function generateQuestions() {
    setBusy(true);
    setError(null);
    try {
      const data = (await askTutor("explain", profile,
        `Write three short listening comprehension questions with brief answers about this passage. Number them 1-3. Passage: ${selected.text}`,
      )) as { answerEn?: string; answerAr?: string };
      setQuestions(`${data.answerEn ?? ""}\n\n${data.answerAr ?? ""}`.trim());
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
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Listening Center</h1>
          <p className="mt-1 text-sm text-muted">Train your ear with realistic audio passages, adjustable speed, and comprehension checks.</p>
        </div>

        <div className="flex flex-wrap gap-2">
          {PASSAGES.map((passage) => (
            <button
              key={passage.id}
              className={cn("chip", selected.id === passage.id && "!border-brand !text-brand")}
              onClick={() => {
                utteranceRef.current = null;
                window.speechSynthesis.cancel();
                setPlaying(false);
                setSelected(passage);
                setQuestions(null);
                setReveal(false);
              }}
            >
              <span className="font-bold">{passage.level}</span> {passage.title}
            </button>
          ))}
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand">{selected.level} · Listening</p>
                <h2 className="mt-1 text-lg font-extrabold">{selected.title}</h2>
              </div>
              <Headphones size={22} className="text-muted" />
            </div>

            <div className="mt-6 grid place-items-center rounded-2xl border border-border bg-surface2/60 py-8">
              <button
                className="grid h-20 w-20 place-items-center rounded-full bg-gradient-to-br from-brand to-cyanx text-white shadow-xl"
                onClick={play}
                aria-label={playing ? "Pause" : "Play passage"}
              >
                {playing ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
              </button>
              <p className="mt-3 text-xs text-muted">{playing ? "Playing — listen for key details" : "Press play and listen"}</p>
            </div>

            <div className="mt-5">
              <label className="label" htmlFor="rate">Speaking speed: {rate.toFixed(1)}×</label>
              <input
                id="rate"
                type="range"
                min="0.5"
                max="1.5"
                step="0.1"
                value={rate}
                onChange={(event) => setRate(Number(event.target.value))}
                className="w-full accent-[var(--brand)]"
              />
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => setReveal((value) => !value)}>
                <Eye size={16} /> {reveal ? "Hide transcript" : "Show transcript"}
              </button>
              <button className="btn btn-primary" onClick={generateQuestions} disabled={busy}>
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Sparkles size={16} />}
                Generate questions
              </button>
            </div>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}

            {reveal && (
              <p className="mt-5 rounded-2xl border border-border bg-surface2/60 p-4 text-sm leading-relaxed">{selected.text}</p>
            )}
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold">Comprehension check</h2>
            {questions ? (
              <pre className="mt-4 whitespace-pre-wrap font-sans text-sm leading-relaxed text-muted">{questions}</pre>
            ) : (
              <p className="mt-8 text-center text-sm text-muted">
                Generate AI questions after listening, then answer them out loud in your next voice session.
              </p>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
