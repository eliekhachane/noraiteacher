"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LearnerProfile } from "@/lib/types";
import type { VoiceCallbacks, VoiceStatus } from "./useVoiceTeacher";
import { askTutor } from "@/lib/tutor-client";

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

/**
 * No-cloud voice mode: browser speech recognition + the server tutor (Ollama)
 * + browser speech synthesis. Real AI, no simulated responses.
 * Chrome/Edge give the best results; other browsers can use the text box.
 */
export function useLocalVoiceTeacher(profile: LearnerProfile, callbacks: VoiceCallbacks = {}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [userPartial, setUserPartial] = useState("");
  const [assistantPartial, setAssistantPartial] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [sessionId] = useState<string | null>("local");

  const recognitionRef = useRef<RecognitionInstance | null>(null);
  const profileRef = useRef(profile);
  const callbacksRef = useRef(callbacks);
  const stoppedRef = useRef(true);
  const speakingRef = useRef(false);
  const lastReplyRef = useRef("");
  const rafRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const restartTimerRef = useRef<number | null>(null);
  profileRef.current = profile;
  callbacksRef.current = callbacks;

  const startRecognition = useCallback(() => {
    const Constructor = getRecognitionConstructor();
    const recognition = recognitionRef.current;
    if (!Constructor || !recognition || stoppedRef.current || speakingRef.current) return;
    try {
      recognition.start();
    } catch {
      /* Already started. */
    }
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!text || stoppedRef.current) return;
      lastReplyRef.current = text;
      speakingRef.current = true;
      setStatus("speaking");
      setAssistantPartial(text);
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = profileRef.current.speakingRate;
      const finish = () => {
        speakingRef.current = false;
        setAssistantPartial("");
        if (!stoppedRef.current) {
          setStatus("listening");
          restartTimerRef.current = window.setTimeout(startRecognition, 250);
        }
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    },
    [startRecognition],
  );

  const handleUserText = useCallback(
    async (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || stoppedRef.current) return;
      setUserPartial("");
      callbacksRef.current.onUserFinal?.(trimmed);
      setStatus("thinking");
      try {
        const data = (await askTutor("chat", profileRef.current, trimmed)) as { answerEn?: string };
        const answer = data.answerEn ?? "";
        if (!answer) throw new Error("The local model returned no answer.");
        callbacksRef.current.onAssistantFinal?.(answer);
        speak(answer);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message);
        setStatus("error");
        callbacksRef.current.onError?.(message);
      }
    },
    [speak],
  );

  const start = useCallback(async () => {
    const Constructor = getRecognitionConstructor();
    if (!Constructor) {
      const message = "Live speech recognition needs Chrome or Edge. You can still type messages in the transcript panel.";
      setError(message);
      setStatus("error");
      return;
    }
    setError(null);
    stoppedRef.current = false;

    // Ask for the microphone explicitly before speech recognition starts, so
    // permission failures produce a clear, actionable message.
    try {
      streamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      setError(
        "Microphone access was denied. Allow microphone permission in your browser's site settings, then press the microphone again. You can also type in the transcript panel.",
      );
      setStatus("error");
      stoppedRef.current = true;
      return;
    }

    const recognition = new Constructor();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      let interim = "";
      for (let index = event.resultIndex; index < event.results.length; index += 1) {
        const result = event.results[index];
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) void handleUserText(transcript);
        else interim += transcript;
      }
      setUserPartial(interim);
    };
    recognition.onerror = (event) => {
      if (event.error === "no-speech" || event.error === "aborted") return;
      const message =
        event.error === "not-allowed" || event.error === "service-not-allowed"
          ? "Microphone access was denied. Allow it in your browser's site settings, then try again. You can also type below."
          : `Speech recognition error: ${event.error ?? "unknown"}`;
      setError(message);
    };
    recognition.onend = () => {
      if (!stoppedRef.current && !speakingRef.current) {
        restartTimerRef.current = window.setTimeout(startRecognition, 200);
      }
    };
    recognitionRef.current = recognition;
    recognition.start();
    setStatus("listening");

    // Microphone level meter (optional visual enhancement).
    try {
      const stream = streamRef.current;
      if (!stream) return;
      const context = new AudioContext();
      audioContextRef.current = context;
      const source = context.createMediaStreamSource(stream);
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      const buffer = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteTimeDomainData(buffer);
        let sum = 0;
        for (const value of buffer) {
          const normalized = (value - 128) / 128;
          sum += normalized * normalized;
        }
        setMicLevel(Math.min(1, Math.sqrt(sum / buffer.length) * 4));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* The visualizer is optional. */
    }
  }, [handleUserText, language, startRecognition]);

  const stop = useCallback(async () => {
    stoppedRef.current = true;
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    window.speechSynthesis.cancel();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    speakingRef.current = false;
    setUserPartial("");
    setAssistantPartial("");
    setMicLevel(0);
    setStatus("idle");
    callbacksRef.current.onSessionEnd?.();
  }, []);

  const interrupt = useCallback(() => {
    window.speechSynthesis.cancel();
    speakingRef.current = false;
    setAssistantPartial("");
    setStatus("listening");
    restartTimerRef.current = window.setTimeout(startRecognition, 200);
  }, [startRecognition]);

  const repeat = useCallback(() => {
    if (lastReplyRef.current) speak(lastReplyRef.current);
  }, [speak]);

  const sendText = useCallback(
    (text: string) => {
      if (!text.trim() || stoppedRef.current) return false;
      void handleUserText(text);
      return true;
    },
    [handleUserText],
  );

  useEffect(
    () => () => {
      stoppedRef.current = true;
      recognitionRef.current?.stop();
      window.speechSynthesis.cancel();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  return {
    status,
    error,
    micLevel,
    userPartial,
    assistantPartial,
    sessionId,
    isConnected: !stoppedRef.current,
    start,
    stop,
    interrupt,
    repeat,
    sendText,
    setLanguage,
    language,
    clearError: () => setError(null),
  };
}
