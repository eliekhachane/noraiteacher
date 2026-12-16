"use client";

import { useRef, useState } from "react";
import { AudioLines, Loader2, Mic, RotateCcw, Volume2 } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";
import { cn } from "@/lib/utils";

interface Feedback {
  score: number;
  issues: string[];
  tips: string[];
  stressedWord: string;
  practiceSentence: string;
}

const DRILLS = [
  "I have been working at this company for five years.",
  "She sells seashells by the seashore.",
  "Could you please send me the report by Friday?",
  "I'd rather stay in and watch a film tonight.",
  "The thirty-three thieves thought that they thrilled the throne throughout Thursday.",
];

type RecognitionInstance = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: unknown) => void) | null;
  onend: (() => void) | null;
};

export default function PronunciationPage() {
  const { profile } = useStore();
  const [sentence, setSentence] = useState(DRILLS[0]);
  const [heard, setHeard] = useState("");
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const recognitionRef = useRef<RecognitionInstance | null>(null);

  function speak(rate = profile.speakingRate) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(sentence);
    utterance.lang = "en-US";
    utterance.rate = rate;
    window.speechSynthesis.speak(utterance);
  }

  function listen() {
    const w = window as unknown as {
      SpeechRecognition?: new () => RecognitionInstance;
      webkitSpeechRecognition?: new () => RecognitionInstance;
    };
    const Constructor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Constructor) {
      setError("Live microphone recognition is not supported in this browser. Type what you said below instead.");
      return;
    }
    const recognition = new Constructor();
    recognition.lang = "en-US";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? "";
      setHeard(transcript);
      setListening(false);
    };
    recognition.onerror = () => {
      setError("Could not hear you. Check microphone permission or type what you said.");
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setListening(true);
    setError(null);
    recognition.start();
  }

  async function analyze() {
    if (!heard.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          task: "pronunciation",
          profile,
          input: { intended: sentence, recognized: heard },
        }),
      });
      const data = (await response.json()) as { result?: Feedback; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Coach unavailable");
      setFeedback(data.result ?? null);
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
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Pronunciation Lab</h1>
          <p className="mt-1 text-sm text-muted">Listen to the reference, repeat it, and get feedback on sounds, stress and rhythm.</p>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
          <section className="card p-6">
            <label className="label" htmlFor="drill">Sentence to practise</label>
            <textarea
              id="drill"
              className="input min-h-24 resize-y leading-relaxed"
              value={sentence}
              onChange={(event) => setSentence(event.target.value)}
            />
            <div className="mt-3 flex flex-wrap gap-2">
              {DRILLS.map((drill) => (
                <button key={drill} className="chip max-w-full truncate" onClick={() => { setSentence(drill); setFeedback(null); }}>
                  {drill.slice(0, 28)}…
                </button>
              ))}
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={() => speak()}><Volume2 size={16} /> Hear reference</button>
              <button className="btn btn-ghost" onClick={() => speak(0.6)}><Volume2 size={16} /> Slow</button>
              <button className={cn("btn", listening ? "btn-danger" : "btn-primary")} onClick={listen}>
                {listening ? <Loader2 size={16} className="animate-spin" /> : <Mic size={16} />}
                {listening ? "Listening…" : "Say it"}
              </button>
            </div>

            <div className="mt-6">
              <label className="label" htmlFor="heard">What Nora heard</label>
              <input
                id="heard"
                className="input"
                placeholder="Speech recognition fills this in — or type it yourself"
                value={heard}
                onChange={(event) => setHeard(event.target.value)}
              />
              <button className="btn btn-primary mt-3 w-full" onClick={analyze} disabled={busy || !heard.trim()}>
                {busy ? <Loader2 size={17} className="animate-spin" /> : <AudioLines size={17} />}
                Analyze my pronunciation
              </button>
              {error && <p className="mt-3 text-sm text-accent">{error}</p>}
            </div>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold">Coach feedback</h2>
            {!feedback ? (
              <div className="mt-10 grid place-items-center text-center">
                <div>
                  <RotateCcw size={28} className="mx-auto text-muted" />
                  <p className="mt-3 text-sm font-medium">No feedback yet</p>
                  <p className="mt-1 text-xs text-muted">Practise a sentence, then analyze it.</p>
                </div>
              </div>
            ) : (
              <div className="mt-5 space-y-4">
                <div className="flex items-center gap-5 rounded-2xl border border-brand/25 bg-brand/10 p-4">
                  <div className="relative grid h-20 w-20 place-items-center rounded-full" style={{ background: `conic-gradient(var(--brand) ${feedback.score * 3.6}deg, var(--surface-2) 0)` }}>
                    <div className="grid h-16 w-16 place-items-center rounded-full bg-surface">
                      <span className="text-xl font-extrabold">{feedback.score}</span>
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-bold">Pronunciation score</p>
                    <p className="text-xs text-muted">Stressed word: <strong>{feedback.stressedWord}</strong></p>
                  </div>
                </div>
                <div>
                  <p className="label">Likely issues</p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-muted">
                    {feedback.issues.map((issue, index) => <li key={index}>{issue}</li>)}
                  </ul>
                </div>
                <div>
                  <p className="label">Coach tips</p>
                  <ul className="list-inside list-disc space-y-1 text-sm text-muted">
                    {feedback.tips.map((tip, index) => <li key={index}>{tip}</li>)}
                  </ul>
                </div>
                <div className="rounded-2xl border border-border bg-surface2/60 p-4">
                  <p className="label">Practise this next</p>
                  <p className="text-sm font-semibold">{feedback.practiceSentence}</p>
                  <button className="btn btn-ghost mt-3" onClick={() => { setSentence(feedback.practiceSentence); setHeard(""); }}>
                    <RotateCcw size={15} /> Load drill
                  </button>
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
