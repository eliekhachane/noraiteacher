"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownUp,
  Check,
  Languages,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Repeat2,
  Send,
  Sparkles,
  Volume2,
} from "lucide-react";
import { useVoiceTeacher, type VoiceStatus } from "@/hooks/useVoiceTeacher";
import { useLocalVoiceTeacher } from "@/hooks/useLocalVoiceTeacher";
import { askTutor } from "@/lib/tutor-client";
import {
  addVocabulary,
  appendMessage,
  endConversation,
  getState,
  recordPractice,
  recordVoiceSession,
  startConversation,
  updateMessage,
  useStore,
} from "@/lib/store";
import { SCENARIOS, type Correction, type LearnerProfile } from "@/lib/types";
import { cn, uid } from "@/lib/utils";

const STATUS_LABEL: Record<VoiceStatus, string> = {
  idle: "Ready when you are",
  connecting: "Connecting to your teacher...",
  connected: "Connected",
  listening: "Listening — speak, then pause briefly",
  thinking: "Nora is thinking...",
  speaking: "Nora is speaking",
  ending: "Ending session...",
  error: "Connection problem",
};

function Waveform({ level, status }: { level: number; status: VoiceStatus }) {
  const active = status === "listening" || status === "speaking";
  const bars = Array.from({ length: 32 }, (_, index) => {
    const base = 0.18 + Math.abs(Math.sin(index * 1.7)) * 0.45;
    const energy = active ? 0.25 + level * 0.9 : 0.1;
    return Math.min(1, base * energy + 0.08);
  });
  return (
    <div className="flex h-28 items-center justify-center gap-[3px]" aria-hidden>
      {bars.map((height, index) => (
        <div
          key={index}
          className={cn("w-[3px] rounded-full sm:w-[4px]", active && "wave-bar")}
          style={{
            height: `${Math.max(6, height * 100)}%`,
            background:
              status === "speaking"
                ? "linear-gradient(to top, var(--cyan), var(--brand))"
                : "linear-gradient(to top, var(--brand), var(--cyan))",
            animationDelay: `${index * 45}ms`,
            opacity: active ? 0.65 + height * 0.35 : 0.35,
          }}
        />
      ))}
    </div>
  );
}

export function VoiceTeacher({ profile }: { profile: LearnerProfile }) {
  const state = useStore();
  const conversationIdRef = useRef<string | null>(null);
  const startedAtRef = useRef<number>(0);
  const [scenario, setScenario] = useState(profile.scenarios[0] ?? "everyday");
  const [textInput, setTextInput] = useState("");
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [arabicByMessage, setArabicByMessage] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const [provider, setProvider] = useState<"openai" | "openrouter">("openrouter");
  const [providerChecked, setProviderChecked] = useState(false);

  useEffect(() => {
    void fetch("/api/health")
      .then((response) => response.json())
      .then((data: { features?: { provider?: string } }) => {
        const p = data.features?.provider;
        if (p === "openai" || p === "openrouter") setProvider(p);
      })
      .catch(() => undefined)
      .finally(() => setProviderChecked(true));
  }, []);

  const onUserFinal = useCallback(async (text: string) => {
    const id = conversationIdRef.current;
    if (!id) return;
    appendMessage(id, { id: uid(), role: "user", text, timestamp: Date.now(), scenario });
    setCorrecting(text);
    try {
      const data = (await askTutor("correct", profile, text)) as {
        corrections?: Correction[];
        naturalAlternative?: string;
        tipAr?: string;
      };
      const corrections = data.corrections ?? [];
      if (corrections.length === 0) return;
      // Read the fresh store after awaiting — closing over `state.conversations`
      // would use a stale snapshot that does not include the just-appended message.
      const current = getState().conversations.find((item) => item.id === id);
      const message = current?.messages.findLast((item) => item.role === "user" && item.text === text);
      if (message) {
        updateMessage(id, message.id, { corrections, translationAr: data.tipAr });
      }
      const conversation = getState().conversations.find((item) => item.id === id);
      const userTurns = conversation?.messages.filter((item) => item.role === "user").length ?? 0;
      if (userTurns > 0 && userTurns % 4 === 0) {
        const samples = conversation?.messages.slice(-8).map((item) => item.text) ?? [];
        void askTutor("extractVocabulary", profile, samples)
          .then((data: { items?: Array<Parameters<typeof addVocabulary>[0]> }) => {
            data.items?.forEach((item) => addVocabulary(item));
          })
          .catch(() => undefined);
      }
    } catch {
      /* Corrections are an enhancement; never break the conversation. */
    } finally {
      setCorrecting(null);
    }
  }, [profile, scenario]);

  const onAssistantFinal = useCallback((text: string) => {
    const id = conversationIdRef.current;
    if (!id) return;
    appendMessage(id, { id: uid(), role: "assistant", text, timestamp: Date.now(), scenario });
  }, [scenario]);

  const voiceCallbacks = {
    onUserFinal,
    onAssistantFinal,
    onSessionEnd: () => {
      const id = conversationIdRef.current;
      if (id) {
        endConversation(id);
        const minutes = Math.max(1, Math.round((Date.now() - startedAtRef.current) / 60000));
        recordPractice(minutes, 1, 0);
      }
      conversationIdRef.current = null;
    },
  };

  const cloudVoice = useVoiceTeacher(profile, voiceCallbacks);
  const speechVoice = useLocalVoiceTeacher(profile, voiceCallbacks);
  // OpenAI Realtime gives lowest-latency cloud voice. OpenRouter uses browser
  // speech recognition for input and cloud tutor for replies (fallback path).
  const voice = provider === "openai" ? cloudVoice : speechVoice;
  const active = voice.status !== "idle" && voice.status !== "error";

  // If the provider resolves to OpenAI while the local voice session is running,
  // stop the mic session so we never leave a zombie recorder behind.
  useEffect(() => {
    if (provider === "openai" && speechVoice.isConnected) speechVoice.stop();
  }, [provider, speechVoice.isConnected]);

  async function handleStart() {
    setNotice(null);
    const id = startConversation(scenario);
    conversationIdRef.current = id;
    startedAtRef.current = Date.now();
    recordVoiceSession();
    const ok = await voice.start();
    if (!ok) {
      endConversation(id);
      conversationIdRef.current = null;
    }
  }

  function handleStop() {
    void voice.stop();
  }

  async function explainArabic(messageId: string, text: string) {
    if (arabicByMessage[messageId]) return;
    try {
      const data = (await askTutor("explain", profile, text)) as { answerAr?: string };
      if (data.answerAr) setArabicByMessage((previous) => ({ ...previous, [messageId]: data.answerAr! }));
    } catch {
      /* ignore */
    }
  }

  const messages = conversationIdRef.current
    ? state.conversations.find((item) => item.id === conversationIdRef.current)?.messages ?? []
    : [];

  return (
    <div className="grid gap-6 xl:grid-cols-[1.35fr_1fr]">
      <section className="card relative overflow-hidden p-6 sm:p-8">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyanx/10 blur-3xl" />

        <div className="relative flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-cyanx text-white shadow-lg">
              <Sparkles size={22} />
            </div>
            <div>
              <p className="text-base font-bold">Nora — AI English Teacher</p>
              <p className="text-xs text-muted">Available 24/7 · remembers your progress</p>
              {providerChecked && (
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-brand">
                  {provider === "openai" ? "OpenAI Realtime voice" : "Cloud tutor · browser speech input"}
                </p>
              )}
            </div>
          </div>
          <div
            className={cn(
              "chip",
              voice.status === "listening" && "!border-success/40 !text-success",
              voice.status === "speaking" && "!border-cyanx/40 !text-cyanx",
            )}
          >
            <span className={cn("h-2 w-2 rounded-full", active ? "bg-success animate-pulse" : "bg-muted")} />
            {STATUS_LABEL[voice.status]}
          </div>
        </div>

        <div className="relative mt-4">
          <Waveform level={voice.micLevel} status={voice.status} />
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            {voice.status === "connecting" && <Loader2 className="animate-spin text-brand" size={30} />}
          </div>
        </div>

        <div className="relative flex flex-col items-center gap-3">
          <button
            type="button"
            onClick={active ? handleStop : handleStart}
            disabled={voice.status === "connecting" || voice.status === "ending"}
            className={cn(
              "relative grid h-24 w-24 place-items-center rounded-full text-white shadow-2xl transition",
              active ? "bg-gradient-to-br from-accent to-rose-500 hover:brightness-110" : "bg-gradient-to-br from-brand to-cyanx hover:brightness-110",
              "disabled:opacity-50",
            )}
            aria-label={active ? "End conversation" : "Start conversation"}
          >
            {active && voice.status !== "ending" && (
              <span className="animate-ripple absolute inset-0 rounded-full border-2 border-white/40" />
            )}
            {active ? <PhoneOff size={32} /> : <Mic size={36} />}
          </button>
          <p className="text-xs text-muted">
            {active ? "Tap to end the conversation" : "Tap the microphone and just start talking"}
          </p>
        </div>

        {active && (
          <div className="relative mt-6 flex flex-wrap justify-center gap-2">
            {provider !== "openai" && voice.status === "listening" && (
              <button className="btn btn-primary" onClick={speechVoice.sendNow}><Send size={16} /> Send what I said</button>
            )}
            <button className="btn btn-ghost" onClick={voice.interrupt}><ArrowDownUp size={16} /> Interrupt</button>
            <button className="btn btn-ghost" onClick={voice.repeat}><Repeat2 size={16} /> Repeat</button>
            <button className="btn btn-ghost" onClick={handleStop}><PhoneOff size={16} /> Stop</button>
          </div>
        )}

        <div className="relative mt-6">
          <label className="label" htmlFor="scenario">Conversation scenario</label>
          <select id="scenario" className="input" value={scenario} onChange={(event) => setScenario(event.target.value)} disabled={active}>
            {SCENARIOS.map((item) => (
              <option key={item.id} value={item.id}>{item.label} — {item.labelAr}</option>
            ))}
          </select>
        </div>

        {provider !== "openai" && (
          <div className="relative mt-4">
            <p className="label">Speech language</p>
            <div className="flex gap-2">
              {[
                { code: "en-US", label: "English" },
                { code: "ar-SA", label: "العربية" },
              ].map((option) => (
                <button
                  key={option.code}
                  className={cn("chip", speechVoice.language === option.code && "!border-brand !text-brand")}
                  onClick={() => speechVoice.setLanguage(option.code)}
                  disabled={active}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-muted">Nora records your voice and transcribes it with cloud speech-to-text on every browser. Speak, then pause for about a second. You can always type below.</p>
          </div>
        )}

        {(voice.userPartial || voice.assistantPartial) && (
          <div className="relative mt-5 space-y-3 rounded-2xl border border-border bg-surface2/60 p-4">
            {voice.userPartial && <p className="text-sm"><span className="font-bold text-brand">You:</span> {voice.userPartial}</p>}
            {voice.assistantPartial && <p className="text-sm"><span className="font-bold text-cyanx">Nora:</span> {voice.assistantPartial}</p>}
          </div>
        )}

        {voice.error && (
          <div className="relative mt-5 flex gap-3 rounded-2xl border border-accent/30 bg-accent/10 p-4 text-sm">
            <AlertCircle size={18} className="shrink-0 text-accent" />
            <div>
              <p className="font-semibold">Voice session problem</p>
              <p className="mt-1 text-muted">{voice.error}</p>
              <p className="mt-2 text-xs text-muted">
                {provider === "openai"
                  ? "Check OPENAI_API_KEY on the server (or add a key in Settings), and allow microphone access."
                  : "Nora will recover automatically. If it keeps happening, run the Voice Diagnostic from Settings, or type your message below."}
              </p>
            </div>
          </div>
        )}

        {notice && (
          <div className="relative mt-4 rounded-2xl border border-warning/30 bg-warning/10 p-3 text-sm text-warning">
            {notice}
            <button className="ml-3 underline" onClick={() => setNotice(null)}>dismiss</button>
          </div>
        )}
      </section>

      <section className="card flex min-h-[520px] flex-col p-5 sm:p-6">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">Live transcript</h2>
            <p className="text-xs text-muted">Saved to your learning history</p>
          </div>
          <Volume2 size={18} className="text-muted" />
        </div>

        <div className="mt-4 flex-1 space-y-3 overflow-y-auto pr-1" style={{ maxHeight: "60vh" }}>
          {messages.length === 0 && !active && (
            <div className="grid h-full place-items-center text-center">
              <div>
                <MicOff size={28} className="mx-auto text-muted" />
                <p className="mt-3 text-sm font-medium">No conversation yet</p>
                <p className="mt-1 text-xs text-muted">Your words and Nora&apos;s replies appear here.</p>
              </div>
            </div>
          )}
          {messages.map((message) => (
            <div
              key={message.id}
              className={cn(
                "rounded-2xl border p-3 text-sm",
                message.role === "user" ? "ml-8 border-brand/25 bg-brand/10" : "mr-8 border-cyanx/25 bg-cyanx/10",
              )}
            >
              <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">
                {message.role === "user" ? "You" : "Nora"}
              </p>
              <p className="leading-relaxed">{message.text}</p>
              {message.corrections && message.corrections.length > 0 && (
                <div className="mt-3 space-y-2 rounded-xl border border-warning/25 bg-warning/10 p-3">
                  {message.corrections.map((correction, index) => (
                    <div key={index} className="text-xs">
                      <p className="line-through text-muted">{correction.original}</p>
                      <p className="font-semibold text-success">→ {correction.corrected}</p>
                      <p className="mt-0.5 text-muted">{correction.explanationEn}</p>
                      {correction.explanationAr && <p className="mt-0.5 text-muted" dir="rtl">{correction.explanationAr}</p>}
                    </div>
                  ))}
                </div>
              )}
              {message.role === "assistant" && (
                <div className="mt-2">
                  {arabicByMessage[message.id] ? (
                    <p className="text-xs text-muted" dir="rtl">{arabicByMessage[message.id]}</p>
                  ) : (
                    <button className="inline-flex items-center gap-1 text-[11px] font-semibold text-brand" onClick={() => void explainArabic(message.id, message.text)}>
                      <Languages size={13} /> Arabic explanation
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
          {correcting && (
            <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin" /> Checking your grammar...</p>
          )}
        </div>

        <form
          className="mt-4 flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            const text = textInput.trim();
            if (!text) return;
            if (!conversationIdRef.current) {
              const id = startConversation(scenario);
              conversationIdRef.current = id;
              startedAtRef.current = Date.now();
            }
            // Ensure cloud voice session is active for OpenAI realtime path.
            if (provider === "openai" && !active) {
              setNotice("For OpenAI Realtime voice, press Start first. Or switch to text mode by using the chat below after starting.");
            }
            if (!voice.sendText(text)) {
              // Fallback: handle typed chat directly via cloud tutor.
              void (async () => {
                const id = conversationIdRef.current!;
                appendMessage(id, { id: uid(), role: "user", text, timestamp: Date.now(), scenario });
                try {
                  const reply = (await askTutor("chat", profile, text)) as { answerEn?: string };
                  const answer = reply.answerEn ?? "";
                  if (answer) {
                    appendMessage(id, { id: uid(), role: "assistant", text: answer, timestamp: Date.now(), scenario });
                    try { window.speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(answer); u.lang = "en-US"; u.rate = profile.speakingRate; window.speechSynthesis.speak(u); } catch {}
                  }
                } catch (e) {
                  setNotice(e instanceof Error ? e.message : "Could not get a reply.");
                }
              })();
              setTextInput("");
              return;
            }
            if (provider === "openai") {
              appendMessage(conversationIdRef.current!, { id: uid(), role: "user", text, timestamp: Date.now(), scenario });
            }
            setTextInput("");
          }}
        >
          <input className="input" placeholder="Or type a message..." value={textInput} onChange={(event) => setTextInput(event.target.value)} />
          <button className="btn btn-primary !px-3" type="submit" aria-label="Send text message"><Send size={16} /></button>
        </form>
        {state.profile.correctionMode === "gentle" && (
          <p className="mt-2 flex items-center gap-1 text-[11px] text-muted"><Check size={12} /> Gentle correction mode is active.</p>
        )}
      </section>
    </div>
  );
}
