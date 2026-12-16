"use client";

import { useState } from "react";
import { BookMarked, Loader2, Plus, RotateCcw, Search, Trash2, Volume2 } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import {
  addVocabulary,
  deleteVocabulary,
  reviewVocabulary,
  useStore,
} from "@/lib/store";
import { newVocabularyScheduling } from "@/lib/srs";
import type { VocabularyItem } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

type Lookup = Omit<VocabularyItem, "id" | "createdAt" | "ease" | "intervalDays" | "repetitions" | "dueAt">;

export default function VocabularyPage() {
  const { profile, vocabulary } = useStore();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | "due">("all");

  const now = Date.now();
  const due = vocabulary.filter((item) => item.dueAt <= now);
  const visible = vocabulary
    .filter((item) => (filter === "all" ? true : item.dueAt <= now))
    .filter((item) =>
      `${item.word} ${item.arabic} ${item.definition}`.toLowerCase().includes(search.toLowerCase()),
    );

  async function lookup() {
    if (!word.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "vocabulary", profile, input: word.trim() }),
      });
      const data = (await response.json()) as { result?: Lookup; error?: string };
      if (!response.ok) throw new Error(data.error ?? "Tutor unavailable");
      if (!data.result) throw new Error("No definition returned");
      addVocabulary(data.result);
      setWord("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  function speak(item: VocabularyItem) {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const utterance = new SpeechSynthesisUtterance(item.word);
    utterance.lang = "en-US";
    utterance.rate = profile.speakingRate;
    window.speechSynthesis.speak(utterance);
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Vocabulary Trainer</h1>
          <p className="mt-1 text-sm text-muted">
            Save words from conversations, get Arabic meanings and examples, then review with spaced repetition.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <MiniStat label="Saved words" value={vocabulary.length} tone="brand" />
          <MiniStat label="Due for review" value={due.length} tone="warning" />
          <MiniStat label="Learned today" value={vocabulary.filter((item) => new Date(item.createdAt).toDateString() === new Date().toDateString()).length} tone="success" />
        </div>

        <section className="card p-6">
          <label className="label" htmlFor="new-word">Look up an English word or phrase</label>
          <div className="flex gap-2">
            <input
              id="new-word"
              className="input"
              placeholder="e.g. resilient, to look forward to…"
              value={word}
              onChange={(event) => setWord(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && lookup()}
            />
            <button className="btn btn-primary !px-4" onClick={lookup} disabled={busy || !word.trim()}>
              {busy ? <Loader2 size={17} className="animate-spin" /> : <Plus size={17} />}
              Add
            </button>
          </div>
          {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          <p className="mt-3 text-xs text-muted">
            Words you speak during voice sessions can also be saved automatically from your transcript.
          </p>
        </section>

        <section className="card p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-bold">My word bank</h2>
            <div className="flex gap-2">
              <div className="relative flex-1 sm:w-64">
                <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                <input className="input !pl-9" placeholder="Search…" value={search} onChange={(event) => setSearch(event.target.value)} />
              </div>
              <div className="flex rounded-xl border border-border bg-surface2 p-1">
                {(["all", "due"] as const).map((option) => (
                  <button
                    key={option}
                    className={cn("rounded-lg px-3 py-1.5 text-xs font-semibold capitalize", filter === option ? "bg-brand text-white" : "text-muted")}
                    onClick={() => setFilter(option)}
                  >
                    {option}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {visible.length === 0 ? (
            <div className="mt-10 grid place-items-center text-center">
              <div>
                <BookMarked size={28} className="mx-auto text-muted" />
                <p className="mt-3 text-sm font-medium">No words here yet</p>
                <p className="mt-1 text-xs text-muted">Add one above or speak with Nora.</p>
              </div>
            </div>
          ) : (
            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {visible.map((item) => (
                <article key={item.id} className="rounded-2xl border border-border bg-surface2/50 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-base font-extrabold">{item.word}</h3>
                        <span className="chip !py-0.5 !text-[10px]">{item.level}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">{item.pronunciation}</p>
                    </div>
                    <div className="flex gap-1">
                      <button className="btn btn-ghost !p-2" onClick={() => speak(item)} aria-label="Pronounce"><Volume2 size={15} /></button>
                      <button className="btn btn-danger !p-2" onClick={() => deleteVocabulary(item.id)} aria-label="Delete"><Trash2 size={15} /></button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm font-semibold" dir="rtl">{item.arabic}</p>
                  <p className="mt-1 text-sm text-muted">{item.definition}</p>
                  <p className="mt-2 rounded-xl bg-surface p-3 text-xs italic">{item.example}</p>
                  <p className="mt-2 text-[11px] text-muted">Synonyms: {item.synonyms.join(", ") || "—"}</p>
                  <p className="mt-1 text-[11px] text-muted">{item.usage}</p>
                  <div className="mt-3 border-t border-border pt-3">
                    <p className="mb-2 flex items-center gap-1 text-[11px] font-semibold text-muted">
                      <RotateCcw size={12} /> Rate your recall
                    </p>
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { label: "Again", quality: 1, style: "btn-danger" },
                        { label: "Hard", quality: 3, style: "btn-ghost" },
                        { label: "Good", quality: 4, style: "btn-ghost" },
                        { label: "Easy", quality: 5, style: "btn-ghost" },
                      ].map((option) => (
                        <button
                          key={option.label}
                          className={cn("btn !px-1 !py-1.5 !text-[11px]", option.style)}
                          onClick={() => reviewVocabulary(item.id, option.quality)}
                        >
                          {option.label}
                        </button>
                      ))}
                    </div>
                    <p className="mt-2 text-[10px] text-muted">
                      Next review: {new Date(item.dueAt).toLocaleDateString()} · interval {item.intervalDays}d · ease {item.ease}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </ProfileGate>
  );
}

function MiniStat({ label, value, tone }: { label: string; value: number; tone: "brand" | "warning" | "success" }) {
  const styles = {
    brand: "text-brand bg-brand/10",
    warning: "text-warning bg-warning/10",
    success: "text-success bg-success/10",
  }[tone];
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className={cn("grid h-10 w-10 place-items-center rounded-xl", styles)}><BookMarked size={18} /></div>
      <div>
        <p className="text-xl font-extrabold">{value}</p>
        <p className="text-[11px] text-muted">{label}</p>
      </div>
    </div>
  );
}

// Keep the scheduling helper referenced for documentation/tooling clarity.
void newVocabularyScheduling;
