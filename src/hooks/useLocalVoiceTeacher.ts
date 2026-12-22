"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LearnerProfile } from "@/lib/types";
import type { VoiceCallbacks, VoiceStatus } from "./useVoiceTeacher";
import { askTutor } from "@/lib/tutor-client";

/**
 * Provider-independent conversational voice controller.
 *
 * Architecture (each layer is independent and can fail without killing the session):
 *   1. Audio capture      - getUserMedia + MediaStream
 *   2. Speech recognition - native Web Speech API when present, else MediaRecorder + cloud STT
 *   3. AI conversation    - POST /api/tutor (OpenRouter / OpenAI)
 *   4. Response processing- JSON parsing + validation
 *   5. Text-to-speech     - browser SpeechSynthesis, with server /api/tts fallback
 *   6. Audio playback     - <audio> element / SpeechSynthesis
 *   7. Conversation state - explicit state machine with watchdog timers
 *
 * Every state transition is guarded by a watchdog so the UI can never get stuck.
 */

export type VoicePhase =
  | "idle"
  | "initializing"
  | "requesting_mic"
  | "listening"
  | "processing_speech"
  | "sending"
  | "thinking"
  | "receiving"
  | "generating_audio"
  | "speaking"
  | "interrupted"
  | "reconnecting"
  | "error";

export type VoiceErrorCategory =
  | "permission"
  | "capture"
  | "stt"
  | "network"
  | "ai"
  | "tts"
  | "playback"
  | "timeout"
  | "unknown";

export interface VoiceDiagnostics {
  phase: VoicePhase;
  engine: "native-speech-recognition" | "media-recorder-cloud-stt" | "none";
  nativeRecognitionAvailable: boolean;
  ttsEngine: "browser" | "server" | "none";
  lastError: string | null;
  lastErrorCategory: VoiceErrorCategory | null;
  lastTranscript: string;
  lastResponse: string;
  lastLatencyMs: number | null;
  sttAttempts: number;
  retryCount: number;
  timestamp: number;
}

type RecognitionEvent = {
  resultIndex: number;
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
};
type RecognitionInstance = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => RecognitionInstance;

function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: RecognitionConstructor;
    webkitSpeechRecognition?: RecognitionConstructor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function pickRecorderMime(): { mime: string; ext: string } {
  if (typeof MediaRecorder === "undefined") return { mime: "", ext: "webm" };
  const candidates: Array<[string, string]> = [
    ["audio/webm;codecs=opus", "webm"],
    ["audio/webm", "webm"],
    ["audio/ogg;codecs=opus", "ogg"],
    ["audio/mp4", "mp4"],
    ["audio/mp4;codecs=mp4a.40.2", "mp4"],
  ];
  for (const [mime, ext] of candidates) {
    if (MediaRecorder.isTypeSupported(mime)) return { mime, ext };
  }
  return { mime: "", ext: "webm" };
}

function extensionFromMime(mime: string, fallback: string): string {
  if (mime.includes("mp4")) return "mp4";
  if (mime.includes("ogg")) return "ogg";
  if (mime.includes("wav")) return "wav";
  return fallback || "webm";
}

async function transcribeBlob(blob: Blob, ext: string, mimeType?: string): Promise<string> {
  const determinedExt = mimeType ? extensionFromMime(mimeType, ext) : ext || "webm";
  const form = new FormData();
  form.append("audio", blob, `audio.${determinedExt}`);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string; code?: string };
    if (!res.ok) {
      const err = new Error(data.error || `Transcription failed (${res.status})`) as Error & { status?: number; code?: string };
      err.status = res.status;
      err.code = data.code;
      throw err;
    }
    const text = (data.text || "").trim();
    if (text) return text;
    // Some phone mics need a moment to settle. Retry once with a fresh FormData.
    await new Promise((r) => setTimeout(r, 600));
    const retry = new FormData();
    retry.append("audio", blob, `audio.${determinedExt}`);
    const res2 = await fetch("/api/transcribe", { method: "POST", body: retry, signal: controller.signal });
    const data2 = (await res2.json().catch(() => ({}))) as { text?: string; error?: string; code?: string };
    if (!res2.ok) {
      const err = new Error(data2.error || `Transcription failed (${res2.status})`) as Error & { status?: number; code?: string };
      err.status = res2.status;
      err.code = data2.code;
      throw err;
    }
    return (data2.text || "").trim();
  } finally {
    clearTimeout(timer);
  }
}

const PHASE_TO_STATUS: Record<VoicePhase, VoiceStatus> = {
  idle: "idle",
  initializing: "connecting",
  requesting_mic: "connecting",
  listening: "listening",
  processing_speech: "thinking",
  sending: "thinking",
  thinking: "thinking",
  receiving: "thinking",
  generating_audio: "speaking",
  speaking: "speaking",
  interrupted: "listening",
  reconnecting: "connecting",
  error: "error",
};

// Read-only snapshot of the most recent voice session for the Diagnostic Center.
let lastVoiceDiagnostics: VoiceDiagnostics = {
  phase: "idle", engine: "none", nativeRecognitionAvailable: false, ttsEngine: "none", lastError: null,
  lastErrorCategory: null, lastTranscript: "", lastResponse: "",
  lastLatencyMs: null, sttAttempts: 0, retryCount: 0, timestamp: 0,
};
export function getLastVoiceDiagnostics(): VoiceDiagnostics {
  return lastVoiceDiagnostics;
}

const INITIAL_DIAGNOSTICS: VoiceDiagnostics = {
  phase: "idle",
  engine: "none",
  nativeRecognitionAvailable: false,
  ttsEngine: "none",
  lastError: null,
  lastErrorCategory: null,
  lastTranscript: "",
  lastResponse: "",
  lastLatencyMs: null,
  sttAttempts: 0,
  retryCount: 0,
  timestamp: 0,
};

export function useLocalVoiceTeacher(profile: LearnerProfile, callbacks: VoiceCallbacks = {}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [userPartial, setUserPartial] = useState("");
  const [assistantPartial, setAssistantPartial] = useState("");
  const [language, setLanguage] = useState("en-US");
  const languageRef = useRef(language);
  useEffect(() => { languageRef.current = language; }, [language]);
  const [sessionId] = useState<string | null>("speech");
  const [diagnostics, setDiagnostics] = useState<VoiceDiagnostics>(INITIAL_DIAGNOSTICS);

  const phaseRef = useRef<VoicePhase>("idle");
  const stoppedRef = useRef(true);
  const preferNativeSttRef = useRef(false);
  const speakingRef = useRef(false);
  const turnInFlightRef = useRef(false);
  const lastReplyRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  const watchdogRef = useRef<number | null>(null);
  const heartbeatRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalizingRef = useRef(false);
  const discardRecordingRef = useRef(false);
  const silenceSinceRef = useRef<number | null>(null);
  const speechDetectedRef = useRef(false);
  const noiseFloorRef = useRef(0.004);
  const recognitionRef = useRef<RecognitionInstance | null>(null);
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const startRecordingRef = useRef<() => void>(() => {});
  const startNativeRecognitionOnceRef = useRef<() => void>(() => {});
  const profileRef = useRef(profile);
  const callbacksRef = useRef(callbacks);
  profileRef.current = profile;
  callbacksRef.current = callbacks;

  const patchDiagnostics = useCallback((patch: Partial<VoiceDiagnostics>) => {
    setDiagnostics((previous) => {
      const next = { ...previous, ...patch, timestamp: Date.now() };
      lastVoiceDiagnostics = next;
      return next;
    });
  }, []);

  const clearWatchdog = useCallback(() => {
    if (watchdogRef.current !== null) {
      window.clearTimeout(watchdogRef.current);
      watchdogRef.current = null;
    }
  }, []);

  const armWatchdog = useCallback(
    (ms: number, action: () => void) => {
      clearWatchdog();
      watchdogRef.current = window.setTimeout(() => {
        watchdogRef.current = null;
        action();
      }, ms);
    },
    [clearWatchdog],
  );

  const transition = useCallback(
    (next: VoicePhase) => {
      phaseRef.current = next;
      setStatus(PHASE_TO_STATUS[next]);
      patchDiagnostics({ phase: next });
    },
    [patchDiagnostics],
  );

  const fail = useCallback(
    (message: string, category: VoiceErrorCategory) => {
      clearWatchdog();
      if (heartbeatRef.current !== null) { window.clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
      stoppedRef.current = true;
      turnInFlightRef.current = false;
      speakingRef.current = false;
      setError(message);
      patchDiagnostics({ lastError: message, lastErrorCategory: category, retryCount: 0 });
      transition("error");
      callbacksRef.current.onError?.(message);
    },
    [clearWatchdog, patchDiagnostics, transition],
  );

  // ---- Audio capture -----------------------------------------------------
  const stopRecorder = useCallback((discard: boolean) => {
    const recorder = recorderRef.current;
    if (!recorder) return;
    if (discard) discardRecordingRef.current = true;
    if (recorder.state === "recording") {
      try {
        recorder.stop();
      } catch {
        /* ignore */
      }
    }
  }, []);

  const finishSpeaking = useCallback(() => {
    clearWatchdog();
    speakingRef.current = false;
    setAssistantPartial("");
    if (stoppedRef.current) return;
    transition("listening");
    restartTimerRef.current = window.setTimeout(() => {
      if (stoppedRef.current) return;
      if (preferNativeSttRef.current) {
        startNativeRecognitionOnceRef.current();
        return;
      }
      if (recognitionRef.current) startRecognition();
      else startRecordingRef.current();
    }, 400);
  }, [clearWatchdog, transition]);
  // eslint-disable-next-line react-hooks/exhaustive-deps

  const playServerTts = useCallback(
    async (text: string) => {
      patchDiagnostics({ ttsEngine: "server" });
      try {
        const res = await fetch("/api/tts", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text, voice: profileRef.current.voice }),
        });
        if (!res.ok) throw new Error(`TTS unavailable (${res.status})`);
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        ttsAudioRef.current = audio;
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          clearWatchdog();
          if (ttsAudioRef.current === audio) ttsAudioRef.current = null;
          URL.revokeObjectURL(url);
          finishSpeaking();
        };
        audio.onended = done;
        audio.onerror = done;
        await audio.play();
        armWatchdog(30000, done);
      } catch {
        // Audio is optional: the reply text is already visible in the transcript.
        finishSpeaking();
      }
    },
    [armWatchdog, clearWatchdog, finishSpeaking, patchDiagnostics],
  );

  const speak = useCallback(
    (text: string) => {
      if (!text || stoppedRef.current) return;
      lastReplyRef.current = text;
      speakingRef.current = true;
      transition("generating_audio");
      setAssistantPartial(text);
      stopRecorder(true);
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
      if (ttsAudioRef.current) {
        try { ttsAudioRef.current.pause(); } catch {}
        ttsAudioRef.current = null;
      }

      const voices = typeof window !== "undefined" ? window.speechSynthesis.getVoices() : [];
      if (!voices.length) {
        // Firefox often has no installed voices — use server-generated audio.
        void playServerTts(text);
        return;
      }

      patchDiagnostics({ ttsEngine: "browser" });
      transition("speaking");
      let finished = false;
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = language.startsWith("ar") ? "ar-SA" : "en-US";
      utterance.rate = profileRef.current.speakingRate;
      const done = () => {
        if (finished) return;
        finished = true;
        finishSpeaking();
      };
      utterance.onend = done;
      utterance.onerror = done;
      window.speechSynthesis.speak(utterance);
      // Firefox may never fire onend when no voice is installed. Never get stuck.
      armWatchdog(8000, () => {
        if (finished) return;
        finished = true;
        window.speechSynthesis.cancel();
        void playServerTts(text);
      });
    },
    [armWatchdog, finishSpeaking, language, patchDiagnostics, playServerTts, stopRecorder, transition],
  );

  const handleUserText = useCallback(
    async (text: string, force = false) => {
      const trimmed = text.trim();
      if (!trimmed || (!force && stoppedRef.current) || turnInFlightRef.current) return;
      turnInFlightRef.current = true;
      setError(null);
      setUserPartial("");
      callbacksRef.current.onUserFinal?.(trimmed);
      transition("thinking");
      setAssistantPartial("Thinking...");
      patchDiagnostics({ lastTranscript: trimmed, sttAttempts: 0 });
      const started = Date.now();
      armWatchdog(45000, () => {
        fail("The AI reply timed out. Check your connection or type your message below.", "timeout");
      });
      try {
        const data = (await askTutor("chat", profileRef.current, trimmed)) as { answerEn?: string };
        const answer = (data.answerEn ?? "").trim();
        if (!answer) throw new Error("The tutor returned no answer.");
        clearWatchdog();
        patchDiagnostics({ lastLatencyMs: Date.now() - started });
        transition("receiving");
        callbacksRef.current.onAssistantFinal?.(answer);
        turnInFlightRef.current = false;
        speak(answer);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        fail(`Could not get an AI reply: ${message}. You can type your message below.`, "ai");
      }
    },
    [armWatchdog, clearWatchdog, fail, patchDiagnostics, speak, transition],
  );

  const startRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition || stoppedRef.current || speakingRef.current) return;
    try {
      recognition.start();
    } catch {
      /* already started */
    }
  }, []);

  const startNativeRecognitionOnce = useCallback(() => {
    const Recognition = getRecognitionConstructor();
    if (!Recognition || stoppedRef.current || speakingRef.current || turnInFlightRef.current) return;
    // Stop any active recorder; native recognition takes over.
    stopRecorder(true);
    const rec = new Recognition();
    recognitionRef.current = rec;
    rec.lang = languageRef.current || "en-US";
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finalText = "";
    rec.onresult = (event: RecognitionEvent) => {
      let interim = "";
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const text = result?.[0]?.transcript ?? "";
        if (result?.isFinal) finalText += text;
        else interim += text;
      }
      const combined = (finalText || interim).trim();
      if (combined) {
        setUserPartial(combined);
      }
    };
    rec.onerror = (event: { error?: string }) => {
      if (stoppedRef.current) return;
      const code = event?.error || "unknown";
      // no-speech/aborted are recoverable - restart.
      if (code === "no-speech" || code === "aborted") {
        if (preferNativeSttRef.current && !stoppedRef.current && !speakingRef.current) {
          setTimeout(() => { if (!stoppedRef.current && !speakingRef.current) startNativeRecognitionOnceRef.current(); }, 400);
        }
        return;
      }
      // For permission/service errors, fall back to clear message.
      fail(`Browser speech recognition error (${code}). You can type your message below.`, "stt");
    };
    rec.onend = () => {
      if (stoppedRef.current) return;
      const text = finalText.trim();
      if (text) {
        void handleUserText(text);
        return;
      }
      // Restart listening if we are in fallback mode.
      if (preferNativeSttRef.current && !stoppedRef.current && !speakingRef.current && !turnInFlightRef.current) {
        setTimeout(() => { if (!stoppedRef.current && !speakingRef.current && !turnInFlightRef.current) startNativeRecognitionOnceRef.current(); }, 350);
      }
    };
    transition("listening");
    try {
      rec.start();
    } catch {
      // If native recognition can't start, fall back to recorder path.
      preferNativeSttRef.current = false;
      startRecordingRef.current();
    }
  }, [fail, handleUserText, stopRecorder, transition]);

  startNativeRecognitionOnceRef.current = startNativeRecognitionOnce;

  const handleRecordingStop = useCallback(
    async (recorder: MediaRecorder, mime: string, ext: string) => {
      clearWatchdog();
      finalizingRef.current = false;
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        return;
      }
      const actualMime = recorder.mimeType || mime || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
      const actualExt = extensionFromMime(actualMime, ext);
      if (blob.size === 0) {
        transition("listening");
        setWatchdogToRetry(1000);
        return;
      }
      transition("sending");
      patchDiagnostics({ sttAttempts: 1 });
      armWatchdog(30000, () => fail("Speech transcription timed out. Try again or type below.", "stt"));
      try {
        const text = await transcribeBlob(blob, actualExt, actualMime);
        if (!text) {
          clearWatchdog();
          setError("I couldn't understand that. Speak closer to the microphone, or type your message below.");
          transition("listening");
          setWatchdogToRetry(1200);
          return;
        }
        clearWatchdog();
        await handleUserText(text);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        const rateLimited = /rate limit|429|RATE_LIMITED/i.test(message);
        if (rateLimited) {
          const Recognition = getRecognitionConstructor();
          if (Recognition && !preferNativeSttRef.current) {
            preferNativeSttRef.current = true;
            clearWatchdog();
            patchDiagnostics({ engine: "native-speech-recognition", lastError: "Cloud STT rate-limited; switched to browser speech recognition." });
            setError("Cloud voice transcription hit its daily limit. Switched to browser speech recognition for now — you can keep speaking, or type below.");
            transition("listening");
            startNativeRecognitionOnceRef.current();
            return;
          }
          fail("Voice transcription hit today's free speech-to-text limit. You can keep chatting by typing below, or try again later / add a Groq or OpenAI key in Settings.", "stt");
        } else {
          fail(`Voice transcription failed: ${message}. You can type your message below.`, "stt");
        }
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [armWatchdog, clearWatchdog, fail, handleUserText, patchDiagnostics, transition],
  );

  const setWatchdogToRetry = useCallback(
    (ms: number) => {
      armWatchdog(ms, () => {
        if (stoppedRef.current) return;
        if (preferNativeSttRef.current) {
          startNativeRecognitionOnceRef.current();
          return;
        }
        if (recognitionRef.current) startRecognition();
        else startRecordingRef.current();
      });
    },
    [armWatchdog, startRecognition],
  );

  const finalizeRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || finalizingRef.current) return;
    finalizingRef.current = true;
    transition("processing_speech");
    try {
      recorder.stop();
    } catch {
      finalizingRef.current = false;
    }
  }, [transition]);

  const startRecording = useCallback(() => {
    if (stoppedRef.current || speakingRef.current || recorderRef.current?.state === "recording") return;
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") {
      fail("Audio recording is not supported in this browser. You can type your message below.", "capture");
      return;
    }
    const { mime, ext } = pickRecorderMime();
    chunksRef.current = [];
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => void handleRecordingStop(recorder, mime, ext);
    // A timeslice guarantees data is delivered even if recording is cut short.
    recorder.start(250);
    silenceSinceRef.current = null;
    speechDetectedRef.current = false;
    transition("listening");
    // Hard ceiling: never record forever, and never leave the UI stuck in listening.
    armWatchdog(8000, () => finalizeRecording());
  }, [armWatchdog, fail, finalizeRecording, handleRecordingStop, transition]);

  startRecordingRef.current = startRecording;

  const startVisualizer = useCallback((stream: MediaStream) => {
    try {
      const context = new AudioContext();
      if (context.state === "suspended") void context.resume();
      audioContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const value of buffer) {
          const n = (value - 128) / 128;
          sum += n * n;
        }
        const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
        setMicLevel(level);
        // Adaptive noise floor: prevents constant background noise from
        // blocking silence detection on phones and Firefox.
        noiseFloorRef.current = Math.min(0.05, Math.max(0.002, noiseFloorRef.current * 0.995 + level * 0.005));
        const speechThreshold = Math.max(0.012, noiseFloorRef.current * 2.2);
        // Natural turn-taking: finalize after a short pause once speech was detected.
        if (!recognitionRef.current && recorderRef.current?.state === "recording") {
          if (level > speechThreshold) {
            speechDetectedRef.current = true;
            silenceSinceRef.current = null;
          } else if (speechDetectedRef.current && silenceSinceRef.current === null) {
            silenceSinceRef.current = Date.now();
          } else if (silenceSinceRef.current && Date.now() - silenceSinceRef.current > 800) {
            silenceSinceRef.current = null;
            finalizeRecording();
          }
        }
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Visualizer is optional.
    }
  }, [finalizeRecording]);

  const SILENT_WAV = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA=";

  const start = useCallback(async () => {
    if (!stoppedRef.current) return false;
    setError(null);
    stoppedRef.current = false;
    preferNativeSttRef.current = false;
    turnInFlightRef.current = false;
    patchDiagnostics({ ...INITIAL_DIAGNOSTICS, timestamp: Date.now() });
    transition("initializing");

    // AudioContext must be created/resumed inside the user gesture.
    try {
      const ctx = new AudioContext();
      if (ctx.state === "suspended") await ctx.resume();
      audioContextRef.current = ctx;
    } catch {
      /* optional */
    }

    // Unlock HTMLAudioElement playback inside the user gesture so the
    // server-TTS fallback can play later on Firefox/iOS (autoplay policies).
    try {
      const unlock = new Audio(SILENT_WAV);
      void unlock.play().catch(() => undefined);
    } catch {
      /* optional */
    }

    transition("requesting_mic");
    armWatchdog(15000, () => fail("Microphone permission timed out. Allow access and try again.", "permission"));

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      fail("Microphone access was denied. Allow it in your browser settings, then try again. You can also type below.", "permission");
      return false;
    }
    clearWatchdog();
    streamRef.current = stream;
    startVisualizer(stream);

    // Universal path: MediaRecorder + cloud STT in EVERY browser.
    // Native SpeechRecognition varies by browser/vendor service (it silently
    // fails on Firefox, Android and iOS). Using one cloud path guarantees
    // identical conversation behaviour everywhere. We only switch to native
    // recognition as a fallback when cloud STT is rate-limited/unavailable.
    const Constructor = getRecognitionConstructor();
    if (preferNativeSttRef.current && Constructor) {
      patchDiagnostics({ engine: "native-speech-recognition", nativeRecognitionAvailable: true });
      startNativeRecognitionOnceRef.current();
    } else {
      patchDiagnostics({ engine: "media-recorder-cloud-stt", nativeRecognitionAvailable: Boolean(Constructor) });
      startRecording();
    }

    // Heartbeat: guarantees the conversation never dies silently after TTS
    // or a failed transition. If we are idle-listening with no active capture,
    // restart capture immediately.
    if (heartbeatRef.current !== null) window.clearInterval(heartbeatRef.current);
    heartbeatRef.current = window.setInterval(() => {
      if (stoppedRef.current || speakingRef.current || turnInFlightRef.current || finalizingRef.current) return;
      if (preferNativeSttRef.current) {
        // Native recognition restarts itself via onend; only kick if nothing is active.
        if (!recognitionRef.current) startNativeRecognitionOnceRef.current();
        return;
      }
      if (recorderRef.current?.state !== "recording") startRecordingRef.current();
    }, 1500);
    return true;
  }, [
    armWatchdog,
    clearWatchdog,
    fail,
    handleUserText,
    language,
    patchDiagnostics,
    startRecognition,
    startRecording,
    startVisualizer,
    transition,
  ]);

  const stop = useCallback(() => {
    stoppedRef.current = true;
    clearWatchdog();
    if (heartbeatRef.current !== null) { window.clearInterval(heartbeatRef.current); heartbeatRef.current = null; }
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    stopRecorder(true);
    recorderRef.current = null;
    window.speechSynthesis.cancel();
    if (ttsAudioRef.current) {
      try { ttsAudioRef.current.pause(); } catch {}
      ttsAudioRef.current = null;
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    speakingRef.current = false;
    turnInFlightRef.current = false;
    setUserPartial("");
    setAssistantPartial("");
    setMicLevel(0);
    transition("idle");
    callbacksRef.current.onSessionEnd?.();
  }, [clearWatchdog, stopRecorder, transition]);

  const interrupt = useCallback(() => {
    window.speechSynthesis.cancel();
    if (ttsAudioRef.current) {
      try { ttsAudioRef.current.pause(); } catch {}
      ttsAudioRef.current = null;
    }
    speakingRef.current = false;
    turnInFlightRef.current = false;
    setAssistantPartial("");
    transition("interrupted");
    stopRecorder(true);
    setWatchdogToRetry(300);
  }, [setWatchdogToRetry, stopRecorder, transition]);

  const repeat = useCallback(() => {
    if (lastReplyRef.current) speak(lastReplyRef.current);
  }, [speak]);

  // Manual turn submission: guarantees the user can send a recording at any
  // time even if ambient noise defeats automatic silence detection.
  const sendNow = useCallback(() => {
    if (stoppedRef.current || speakingRef.current) return;
    finalizeRecording();
  }, [finalizeRecording]);

  const sendText = useCallback(
    (text: string) => {
      if (!text.trim()) return false;
      // Typed chat must still work after a voice session has failed.
      void handleUserText(text, true);
      return true;
    },
    [handleUserText],
  );

  useEffect(
    () => () => {
      stoppedRef.current = true;
      clearWatchdog();
      if (heartbeatRef.current !== null) window.clearInterval(heartbeatRef.current);
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [clearWatchdog],
  );

  return {
    status,
    error,
    micLevel,
    userPartial,
    assistantPartial,
    sessionId,
    isConnected: !stoppedRef.current,
    phase: phaseRef.current,
    diagnostics,
    start,
    stop,
    interrupt,
    repeat,
    sendNow,
    sendText,
    setLanguage,
    language,
    clearError: () => setError(null),
  };
}
