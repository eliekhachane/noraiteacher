"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowDownUp,
  Loader2,
  Maximize2,
  Mic,
  Minimize2,
  PhoneOff,
  Repeat2,
  Send,
  Shuffle,
  Sparkles,
} from "lucide-react";
import { LiveTranscript } from "@/components/LiveTranscript";
import { useVoiceTeacher, type VoiceStatus } from "@/hooks/useVoiceTeacher";
import { useLocalVoiceTeacher } from "@/hooks/useLocalVoiceTeacher";
import { askTutor } from "@/lib/tutor-client";
import {
  addVocabulary,
  appendMessage,
  deleteConversation,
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
  const [correcting, setCorrecting] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [transcriptVersion, setTranscriptVersion] = useState(0);
  const [provider, setProvider] = useState<"openai" | "openrouter">("openrouter");
  const [providerChecked, setProviderChecked] = useState(false);
  const [focusMode, setFocusMode] = useState(false);
  const [suggestion, setSuggestion] = useState<string | null>(null);
  const [localAiStatus, setLocalAiStatus] = useState<{status:string;message:string;progress:number}>({status:"idle",message:"Local AI not loaded yet.",progress:0});
  const [localSttStatus, setLocalSttStatus] = useState<{status:string;message:string;progress:number}>({status:"idle",message:"Local speech model not loaded yet.",progress:0});

  useEffect(() => {
    let offAi: (() => void) | undefined;
    let offStt: (() => void) | undefined;
    void import("@/lib/local-ai").then((m) => { offAi = m.onLocalAiProgress((p) => setLocalAiStatus({ status: p.status, message: p.message, progress: p.progress })); }).catch(() => {});
    void import("@/lib/local-stt").then((m) => { offStt = m.onLocalSttProgress((p) => setLocalSttStatus({ status: p.status, message: p.message, progress: p.progress })); }).catch(() => {});
    return () => { offAi?.(); offStt?.(); };
  }, []);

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
    // Preload free local models (on-device). No paid APIs.
    void import("@/lib/local-ai").then((m) => m.initLocalAi()).catch(() => {});
    void import("@/lib/local-stt").then((m) => m.initLocalStt()).catch(() => {});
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

  function handleSendText(text: string) {
    if (!conversationIdRef.current) {
      const id = startConversation(scenario);
      conversationIdRef.current = id;
      startedAtRef.current = Date.now();
    }
    const id = conversationIdRef.current;
    setSuggestion(null);
    if (provider === "openai" && !active) {
      setNotice("For OpenAI Realtime voice, press Start first. You can also keep typing here.");
    }
    if (!voice.sendText(text)) {
      // Typed chat always works, even when the voice session is idle or failed.
      void (async () => {
        appendMessage(id, { id: uid(), role: "user", text, timestamp: Date.now(), scenario });
        try {
          const reply = (await askTutor("chat", profile, text)) as { answerEn?: string; followUp?: string };
          const answer = reply.answerEn ?? "";
          if (answer) {
            appendMessage(id, { id: uid(), role: "assistant", text: answer, timestamp: Date.now(), scenario });
            if (typeof reply.followUp === "string" && reply.followUp.trim()) setSuggestion(reply.followUp.trim());
            try {
              window.speechSynthesis.cancel();
              const u = new SpeechSynthesisUtterance(answer);
              u.lang = "en-US";
              u.rate = profile.speakingRate;
              window.speechSynthesis.speak(u);
            } catch {}
          }
        } catch (cause) {
          setNotice(cause instanceof Error ? cause.message : "Could not get a reply.");
        }
      })();
      return;
    }
    if (provider === "openai") {
      appendMessage(id, { id: uid(), role: "user", text, timestamp: Date.now(), scenario });
    }
  }

  function handleClearTranscript() {
    if (conversationIdRef.current) {
      deleteConversation(conversationIdRef.current);
      conversationIdRef.current = null;
      // Ref changes alone do not re-render; force the transcript to recompute.
      setTranscriptVersion((v) => v + 1);
    }
    setSuggestion(null);
    setNotice(null);
  }

  const QUICK_TOPICS = [
    "Introduce yourself to me",
    "Help me order food at a restaurant",
    "Interview me for a job",
    "Let's talk about my day",
    "Correct my English while we chat",
  ];

  function handleSurprise() {
    const pick = SCENARIOS[Math.floor(Math.random() * SCENARIOS.length)] ?? SCENARIOS[0];
    const starters: Record<string, string> = {
      everyday: "Surprise me with a fun everyday conversation topic.",
      business: "Let's roleplay a business meeting. You start.",
      interview: "Interview me for a job. Ask the first question.",
      presentation: "I need to practice a short presentation. Help me start.",
      travel: "Let's roleplay a travel situation. You pick the place.",
      social: "Start a friendly social conversation with me.",
      service: "Let's roleplay a customer service situation. You be the staff.",
      "it-tech": "Ask me about an IT problem I need to solve.",
      "it-networking": "Let's roleplay a network or cybersecurity issue at work.",
      "it-servers": "Let's talk about servers or storage at work. Ask me a question.",
    };
    setScenario(pick.id);
    handleSendText(starters[pick.id] ?? QUICK_TOPICS[Math.floor(Math.random() * QUICK_TOPICS.length)]);
  }

  void transcriptVersion; // forces recomputation after clearing the transcript
  const messages = conversationIdRef.current
    ? state.conversations.find((item) => item.id === conversationIdRef.current)?.messages ?? []
    : [];

  return (
    <div className={cn("grid gap-6", focusMode ? "xl:grid-cols-1" : "xl:grid-cols-[1.35fr_1fr]")}>
      <section className={cn("card relative overflow-hidden p-6 sm:p-8", focusMode && "min-h-[72vh]")}>
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-brand/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-64 w-64 rounded-full bg-cyanx/10 blur-3xl" />

        <div className="relative flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-gradient-to-br from-brand to-cyanx text-white shadow-lg">
              <Sparkles size={22} />
            </div>
            <div>
              <p className="text-base font-bold">Nora — AI English Teacher</p>
              <p className="text-xs text-muted">Available 24/7 · remembers your progress</p>
              <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-brand">
                Free local AI · on-device speech
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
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
            <button
              type="button"
              className="btn btn-ghost !px-2 !py-2"
              onClick={() => setFocusMode((v) => !v)}
              aria-label={focusMode ? "Show transcript" : "Focus on call"}
              title={focusMode ? "Show transcript" : "Focus on call"}
            >
              {focusMode ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
            </button>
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
          <div className="flex items-end justify-between gap-3">
            <label className="label mb-0" htmlFor="scenario">Conversation scenario</label>
            <button type="button" className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand hover:underline" onClick={handleSurprise} disabled={voice.status === "connecting" || voice.status === "ending"}>
              <Shuffle size={13} /> Surprise me
            </button>
          </div>
          <select id="scenario" className="input mt-2" value={scenario} onChange={(event) => setScenario(event.target.value)} disabled={active}>
            {SCENARIOS.map((item) => (
              <option key={item.id} value={item.id}>{item.label} — {item.labelAr}</option>
            ))}
          </select>
          {!active && messages.length === 0 && (
            <div className="mt-3 flex flex-wrap gap-2">
              {QUICK_TOPICS.map((topic) => (
                <button
                  key={topic}
                  type="button"
                  className="rounded-full border border-border bg-surface2/70 px-3 py-1.5 text-[11px] font-medium text-muted transition hover:border-brand/40 hover:text-foreground"
                  onClick={() => handleSendText(topic)}
                >
                  {topic}
                </button>
              ))}
            </div>
          )}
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
            <p className="mt-2 text-[11px] text-muted">Nora listens and thinks on your device (free, no AI credits). The first time, speech/AI models may download and be cached for offline-like reuse. Speak, then pause briefly. You can always type below.</p>
          </div>
        )}

        <div className="relative mt-5 rounded-2xl border border-border bg-surface2/50 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Free local AI status</p>
          <div className="mt-2 space-y-2 text-xs">
            <div>
              <div className="flex items-center justify-between gap-3"><span className="font-semibold">AI tutor</span><span className="text-muted">{localAiStatus.status}</span></div>
              <p className="mt-0.5 text-muted">{localAiStatus.message}</p>
              {localAiStatus.status === "loading" && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-brand" style={{width: `${Math.round(localAiStatus.progress*100)}%`}} /></div>}
            </div>
            <div>
              <div className="flex items-center justify-between gap-3"><span className="font-semibold">Speech recognition</span><span className="text-muted">{localSttStatus.status}</span></div>
              <p className="mt-0.5 text-muted">{localSttStatus.message}</p>
              {localSttStatus.status === "loading" && <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-border"><div className="h-full rounded-full bg-cyanx" style={{width: `${Math.round(localSttStatus.progress*100)}%`}} /></div>}
            </div>
            <p className="text-[11px] text-muted">No paid API. Models download once and are cached by your browser.</p>
          </div>
        </div>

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

      <div className={cn(focusMode && "mx-auto w-full max-w-2xl")}>
        <LiveTranscript
          messages={focusMode ? messages.slice(-6) : messages}
          thinking={Boolean(correcting) || voice.status === "thinking"}
          profile={profile}
          speakingRate={profile.speakingRate}
          suggestion={suggestion}
          onSend={handleSendText}
          onClear={handleClearTranscript}
        />
      </div>
    </div>
  );
}
