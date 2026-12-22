"use client";

import { useEffect, useRef, useState } from "react";
import {
  Check,
  Copy,
  Languages,
  Loader2,
  MessageCircle,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Trash2,
  Volume2,
} from "lucide-react";
import { askTutor } from "@/lib/tutor-client";
import type { CorrectionMode, LearnerProfile, TranscriptMessage } from "@/lib/types";
import { cn } from "@/lib/utils";

const STARTERS = [
  "Hi Nora, let's introduce ourselves",
  "Tell me about my day in English",
  "Help me practise the past tense",
  "Correct my English gently",
];

function timeLabel(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface LiveTranscriptProps {
  messages: TranscriptMessage[];
  thinking: boolean;
  profile: LearnerProfile;
  speakingRate: number;
  suggestion?: string | null;
  onSend: (text: string) => void;
  onClear: () => void;
}

export function LiveTranscript({
  messages,
  thinking,
  profile,
  speakingRate,
  suggestion,
  onSend,
  onClear,
}: LiveTranscriptProps) {
  const [input, setInput] = useState("");
  const [arabicByMessage, setArabicByMessage] = useState<Record<string, string>>({});
  const [loadingArabic, setLoadingArabic] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const nearBottomRef = useRef(true);

  // Auto-scroll only when the learner is already near the bottom.
  useEffect(() => {
    if (nearBottomRef.current && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages.length, thinking]);

  function handleScroll() {
    const el = scrollRef.current;
    if (!el) return;
    nearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 120;
  }

  function submit(text: string) {
    const trimmed = text.trim();
    if (!trimmed) return;
    onSend(trimmed);
    setInput("");
    nearBottomRef.current = true;
    inputRef.current?.focus();
  }

  function replay(text: string) {
    try {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = "en-US";
      u.rate = speakingRate;
      window.speechSynthesis.speak(u);
    } catch {
      /* audio playback optional */
    }
  }

  async function explainArabic(messageId: string, text: string) {
    if (arabicByMessage[messageId] || loadingArabic) return;
    setLoadingArabic(messageId);
    try {
      const data = (await askTutor("explain", profile, text)) as { answerAr?: string };
      if (data.answerAr) setArabicByMessage((prev) => ({ ...prev, [messageId]: data.answerAr! }));
    } catch {
      /* keep the UI calm; the learner can retry */
    } finally {
      setLoadingArabic(null);
    }
  }

  async function copyTranscript() {
    const text = messages.map((m) => `${m.role === "user" ? "You" : "Nora"}: ${m.text}`).join("\n\n");
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard blocked */
    }
  }

  return (
    <section className="card flex min-h-[560px] flex-col overflow-hidden p-0 sm:p-0">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border px-5 py-4">
        <div className="flex items-center gap-2.5">
          <div className="grid h-9 w-9 place-items-center rounded-xl bg-brand/15 text-brand">
            <MessageCircle size={18} />
          </div>
          <div>
            <h2 className="text-base font-bold leading-tight">Live transcript</h2>
            <p className="text-[11px] text-muted">
              {messages.length === 0
                ? "Saved to your learning history"
                : `${messages.length} message${messages.length === 1 ? "" : "s"} · saved automatically`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            className="btn btn-ghost !px-2.5 !py-1.5 text-xs"
            onClick={() => void copyTranscript()}
            disabled={messages.length === 0}
            title="Copy transcript"
          >
            {copied ? <Check size={14} className="text-success" /> : <Copy size={14} />}
            <span className="hidden sm:inline">{copied ? "Copied" : "Copy"}</span>
          </button>
          <button
            type="button"
            className="btn btn-ghost !px-2.5 !py-1.5 text-xs"
            onClick={onClear}
            disabled={messages.length === 0}
            title="Start a new transcript"
          >
            <Trash2 size={14} />
            <span className="hidden sm:inline">Clear</span>
          </button>
        </div>
      </div>

      {/* Messages */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="flex-1 space-y-4 overflow-y-auto px-4 py-5 sm:px-5"
        style={{ maxHeight: "min(62vh, 640px)" }}
      >
        {messages.length === 0 && (
          <div className="mx-auto flex max-w-sm flex-col items-center py-8 text-center">
            <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand/10 text-brand">
              <MicOff size={24} />
            </div>
            <p className="mt-4 text-sm font-bold">Your conversation starts here</p>
            <p className="mt-1 text-xs leading-relaxed text-muted">
              Speak with Nora above, or type a message below. Corrections and Arabic help appear right inside the chat.
            </p>
            <div className="mt-5 flex w-full flex-col gap-2">
              {STARTERS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => submit(s)}
                  className="rounded-xl border border-border bg-surface2/60 px-3 py-2 text-left text-xs font-medium transition hover:border-brand/40 hover:text-brand"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message) => {
          const isUser = message.role === "user";
          return (
            <div key={message.id} className={cn("flex items-start gap-2.5", isUser && "flex-row-reverse")}>
              <div
                className={cn(
                  "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-xl text-white shadow-sm",
                  isUser ? "bg-gradient-to-br from-slate-500 to-slate-600" : "bg-gradient-to-br from-brand to-cyanx",
                )}
                aria-hidden
              >
                {isUser ? <span className="text-xs font-bold">{(profile.displayName || "Y").slice(0, 1).toUpperCase()}</span> : <Sparkles size={15} />}
              </div>
              <div className={cn("min-w-0 max-w-[85%] space-y-2", isUser && "flex flex-col items-end")}>
                <div className="flex items-center gap-2 px-1 text-[10px] font-semibold uppercase tracking-wider text-muted">
                  <span>{isUser ? "You" : "Nora"}</span>
                  <span className="font-normal normal-case">{timeLabel(message.timestamp)}</span>
                </div>

                <div
                  className={cn(
                    "rounded-2xl border px-3.5 py-2.5 text-sm leading-relaxed shadow-sm",
                    isUser ? "rounded-tr-sm border-brand/25 bg-brand/10" : "rounded-tl-sm border-cyanx/25 bg-cyanx/10",
                  )}
                >
                  <p className="whitespace-pre-wrap break-words">{message.text}</p>
                </div>

                {/* Structured correction card */}
                {message.corrections && message.corrections.length > 0 && (
                  <div className="w-full space-y-2 rounded-xl border border-warning/30 bg-warning/10 p-3">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-warning">
                      {message.corrections.length === 1 ? "Correction" : `${message.corrections.length} corrections`}
                    </p>
                    {message.corrections.map((correction, index) => (
                      <div key={index} className="space-y-1 text-xs">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-semibold text-accent line-through">{correction.original}</span>
                          <span className="text-muted">→</span>
                          <span className="font-bold text-success">{correction.corrected}</span>
                          <span className="rounded-md bg-warning/15 px-1.5 py-0.5 text-[10px] uppercase text-warning">{correction.category}</span>
                        </div>
                        <p className="text-muted">{correction.explanationEn}</p>
                        {correction.explanationAr && <p className="text-muted" dir="rtl">{correction.explanationAr}</p>}
                      </div>
                    ))}
                  </div>
                )}

                {/* Assistant actions */}
                {!isUser && (
                  <div className="flex flex-wrap items-center gap-2 px-1">
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline"
                      onClick={() => replay(message.text)}
                    >
                      <Volume2 size={13} /> Listen
                    </button>
                    <button
                      type="button"
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand hover:underline disabled:opacity-60"
                      onClick={() => void explainArabic(message.id, message.text)}
                      disabled={Boolean(arabicByMessage[message.id]) || loadingArabic === message.id}
                    >
                      {loadingArabic === message.id ? <Loader2 size={13} className="animate-spin" /> : <Languages size={13} />}
                      {arabicByMessage[message.id] ? "Arabic shown" : "Arabic explanation"}
                    </button>
                  </div>
                )}
                {!isUser && arabicByMessage[message.id] && (
                  <p className="rounded-xl border border-border bg-surface2/60 px-3 py-2 text-xs leading-relaxed text-muted" dir="rtl">
                    {arabicByMessage[message.id]}
                  </p>
                )}
              </div>
            </div>
          );
        })}

        {thinking && (
          <div className="flex items-center gap-2 px-1 text-xs text-muted">
            <Loader2 size={14} className="animate-spin text-brand" />
            <span>Nora is thinking…</span>
          </div>
        )}
      </div>

      {/* Composer */}
      <div className="border-t border-border bg-surface2/40 px-4 py-3 sm:px-5">
        {suggestion && !thinking && (
          <div className="mb-3">
            <p className="mb-1.5 text-[10px] font-bold uppercase tracking-wider text-muted">Suggested reply</p>
            <button type="button" className="rounded-full border border-brand/25 bg-brand/10 px-3 py-1.5 text-xs font-medium text-brand transition hover:bg-brand/15" onClick={() => submit(suggestion)}>{suggestion}</button>
          </div>
        )}
        <form
          className="flex items-end gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            submit(input);
          }}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit(input);
              }
            }}
            placeholder="Type a message to Nora…"
            aria-label="Type a message to Nora"
            className="input max-h-28 min-h-[42px] flex-1 resize-none py-2.5 leading-snug"
          />
          <button
            className="btn btn-primary !h-[42px] !px-3.5"
            type="submit"
            disabled={!input.trim()}
            aria-label="Send message"
            title="Send message"
          >
            <Send size={16} />
          </button>
        </form>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[10px] text-muted">
          <span>Enter to send · Shift+Enter for a new line</span>
          <span className="inline-flex items-center gap-1">
            {profile.correctionMode === "gentle" ? <Check size={11} /> : <RotateCcw size={11} />}
            {profile.correctionMode} corrections
          </span>
        </div>
      </div>
    </section>
  );
}
