"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { ArrowRight, Loader2, MessageCircle, Mic, Send, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { appendMessage, endConversation, saveProfile, startConversation, useStore } from "@/lib/store";
import { SCENARIOS } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  arabic?: string;
  vocabulary?: string[];
}

export default function PracticePage() {
  const router = useRouter();
  const { profile } = useStore();
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const conversationIdRef = useRef<string | null>(null);

  function chooseScenario(id: string) {
    saveProfile({ scenarios: [id, ...profile.scenarios.filter((item) => item !== id)] });
    router.push("/speak");
  }

  async function send(event: React.FormEvent) {
    event.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setError(null);
    setBusy(true);
    if (!conversationIdRef.current) conversationIdRef.current = startConversation("text-practice");
    appendMessage(conversationIdRef.current, { id: uid(), role: "user", text, timestamp: Date.now() });
    setMessages((previous) => [...previous, { id: uid(), role: "user", text }]);
    try {
      const response = await fetch("/api/tutor", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task: "chat", profile, input: text }),
      });
      const data = (await response.json()) as {
        result?: { answerEn?: string; answerAr?: string; keyVocabulary?: string[] };
        error?: string;
      };
      if (!response.ok) throw new Error(data.error ?? "Tutor unavailable");
      const answer = data.result?.answerEn ?? "";
      const reply: ChatMessage = {
        id: uid(),
        role: "assistant",
        text: answer,
        arabic: data.result?.answerAr,
        vocabulary: data.result?.keyVocabulary,
      };
      setMessages((previous) => [...previous, reply]);
      appendMessage(conversationIdRef.current, { id: reply.id, role: "assistant", text: answer, timestamp: Date.now() });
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
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Conversation Practice</h1>
          <p className="mt-1 text-sm text-muted">Pick a real-world scenario, or type to Nora when you cannot speak.</p>
        </div>

        <section>
          <h2 className="mb-3 text-sm font-bold">Choose a scenario — opens the voice room</h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SCENARIOS.map((scenario) => {
              const active = profile.scenarios[0] === scenario.id;
              return (
                <button
                  key={scenario.id}
                  onClick={() => chooseScenario(scenario.id)}
                  className={cn(
                    "group flex items-center justify-between rounded-2xl border p-4 text-left transition hover:-translate-y-0.5",
                    active ? "border-brand/50 bg-brand/10" : "border-border bg-surface hover:border-brand/40",
                  )}
                >
                  <div>
                    <p className="text-sm font-bold capitalize">{scenario.label}</p>
                    <p className="mt-0.5 text-xs text-muted" dir="rtl">{scenario.labelAr}</p>
                  </div>
                  <ArrowRight size={17} className="text-muted group-hover:text-brand" />
                </button>
              );
            })}
          </div>
        </section>

        <section className="card flex min-h-[480px] flex-col p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-base font-bold">
                <MessageCircle size={18} className="text-brand" /> Text practice with Nora
              </h2>
              <p className="text-xs text-muted">Powered by the same teacher instructions as voice.</p>
            </div>
            <Link href="/speak" className="btn btn-ghost !py-2 !text-xs">
              <Mic size={14} /> Switch to voice
            </Link>
          </div>

          <div className="mt-4 flex-1 space-y-3 overflow-y-auto" style={{ maxHeight: "50vh" }}>
            {messages.length === 0 && (
              <div className="grid h-full place-items-center text-center">
                <div>
                  <Sparkles size={26} className="mx-auto text-muted" />
                  <p className="mt-2 text-sm font-medium">Write to Nora in English or Arabic</p>
                  <p className="mt-1 text-xs text-muted">She will answer, correct, and ask you to continue.</p>
                </div>
              </div>
            )}
            {messages.map((message) => (
              <div
                key={message.id}
                className={cn(
                  "max-w-[85%] rounded-2xl border p-3 text-sm",
                  message.role === "user"
                    ? "ml-auto border-brand/25 bg-brand/10"
                    : "mr-auto border-cyanx/25 bg-cyanx/10",
                )}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{message.text}</p>
                {message.arabic && <p className="mt-2 text-xs text-muted" dir="rtl">{message.arabic}</p>}
                {message.vocabulary && message.vocabulary.length > 0 && (
                  <p className="mt-2 text-[11px] text-muted">Key words: {message.vocabulary.join(" · ")}</p>
                )}
              </div>
            ))}
            {busy && <Loader2 size={18} className="animate-spin text-brand" />}
            {error && <p className="text-sm text-accent">{error}</p>}
          </div>

          <form className="mt-4 flex gap-2" onSubmit={send}>
            <input className="input" placeholder="Type your message…" value={input} onChange={(event) => setInput(event.target.value)} />
            <button className="btn btn-primary !px-3" type="submit" disabled={busy} aria-label="Send">
              <Send size={16} />
            </button>
          </form>
        </section>
      </div>
    </ProfileGate>
  );
}
