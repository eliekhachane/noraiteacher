"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LearnerProfile } from "@/lib/types";
import { askTutor } from "@/lib/tutor-client";
import { browserTranscribe } from "@/lib/browser-stt";
import type { VoiceCallbacks, VoiceStatus } from "./useVoiceTeacher";

function pickMimeType(): { mime: string; format: string } {
  const candidates: Array<{ mime: string; format: string }> = [
    { mime: "audio/webm;codecs=opus", format: "webm" },
    { mime: "audio/webm", format: "webm" },
    { mime: "audio/ogg;codecs=opus", format: "ogg" },
    { mime: "audio/mp4", format: "m4a" },
  ];
  if (typeof MediaRecorder === "undefined") return candidates[0];
  return candidates.find((item) => MediaRecorder.isTypeSupported(item.mime)) ?? candidates[0];
}

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(new Error("Could not read the recorded audio."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Universal voice mode: records microphone audio, transcribes it on the server
 * (OpenRouter STT), gets the tutor reply, and speaks it. Works in every browser
 * that supports getUserMedia + MediaRecorder, including Firefox and mobile.
 */
export function useMediaVoiceTeacher(profile: LearnerProfile, callbacks: VoiceCallbacks = {}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [userPartial, setUserPartial] = useState("");
  const [assistantPartial, setAssistantPartial] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [sessionId] = useState<string | null>("media");

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const stoppedRef = useRef(true);
  const speakingRef = useRef(false);
  const finalizingRef = useRef(false);
  const lastReplyRef = useRef("");
  const profileRef = useRef(profile);
  const callbacksRef = useRef(callbacks);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const silenceSinceRef = useRef<number | null>(null);
  const speechDetectedRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const restartRecordingRef = useRef<() => void>(() => undefined);
  profileRef.current = profile;
  callbacksRef.current = callbacks;

  const stopPlayback = useCallback(() => {
    window.speechSynthesis.cancel();
    speakingRef.current = false;
    setAssistantPartial("");
  }, []);

  const finalizeRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || finalizingRef.current) return;
    finalizingRef.current = true;
    setStatus("thinking");
    recorder.stop();
  }, []);

  const speak = useCallback(
    (text: string) => {
      if (!text || stoppedRef.current) return;
      lastReplyRef.current = text;
      speakingRef.current = true;
      setStatus("speaking");
      setAssistantPartial(text);
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-US";
      utterance.rate = profileRef.current.speakingRate;
      const finish = () => {
        speakingRef.current = false;
        setAssistantPartial("");
        if (!stoppedRef.current) {
          setStatus("listening");
          restartTimerRef.current = window.setTimeout(() => restartRecordingRef.current(), 400);
        }
      };
      utterance.onend = finish;
      utterance.onerror = finish;
      window.speechSynthesis.speak(utterance);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const processAudio = useCallback(
    async (blob: Blob) => {
      try {
        const onProgress = (text: string) => {
          window.dispatchEvent(new CustomEvent("ai-model-progress", { detail: { text, progress: 0.5 } }));
        };
        let text = "";
        try {
          text = await browserTranscribe(blob, language.startsWith("ar") ? "ar" : "en", onProgress);
        } finally {
          window.dispatchEvent(new CustomEvent("ai-model-progress", { detail: { text: "", progress: 1 } }));
        }
        if (!text) {
          setStatus("listening");
          if (!stoppedRef.current) restartTimerRef.current = window.setTimeout(startRecording, 300);
          return;
        }
        setUserPartial("");
        callbacksRef.current.onUserFinal?.(text);
        setStatus("thinking");
        const reply = (await askTutor("chat", profileRef.current, text)) as { answerEn?: string };
        const answer = reply.answerEn ?? "";
        if (!answer) throw new Error("The tutor returned no answer.");
        callbacksRef.current.onAssistantFinal?.(answer);
        speak(answer);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        setError(message);
        setStatus("error");
        callbacksRef.current.onError?.(message);
      } finally {
        finalizingRef.current = false;
      }
    },
    [language, speak],
  );

  const startRecording = useCallback(() => {
    if (stoppedRef.current || speakingRef.current || recorderRef.current?.state === "recording") return;
    const stream = streamRef.current;
    const choice = pickMimeType();
    if (!stream) return;

    chunksRef.current = [];
    const recorder = new MediaRecorder(stream, { mimeType: choice.mime });
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
      const blob = new Blob(chunksRef.current, { type: choice.mime });
      void processAudio(blob);
    };
    recorder.start();
    silenceSinceRef.current = null;
    speechDetectedRef.current = false;
    setStatus("listening");
    maxTimerRef.current = window.setTimeout(() => void finalizeRecording(), 15000);
  }, [finalizeRecording, processAudio]);

  restartRecordingRef.current = startRecording;

  const start = useCallback(async () => {
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      stoppedRef.current = false;

      // Level meter for the waveform and simple end-of-speech detection.
      try {
        const context = new AudioContext();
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
            const normalized = (value - 128) / 128;
            sum += normalized * normalized;
          }
          const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
          setMicLevel(level);
          if (level > 0.035) {
            speechDetectedRef.current = true;
            silenceSinceRef.current = null;
          } else if (speechDetectedRef.current && silenceSinceRef.current === null) {
            silenceSinceRef.current = Date.now();
          } else if (silenceSinceRef.current && Date.now() - silenceSinceRef.current > 1200) {
            silenceSinceRef.current = null;
            void finalizeRecording();
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        /* Visualizer/silence detection is optional. */
      }

      startRecording();
    } catch {
      setError(
        "Microphone access was denied. Allow microphone permission in your browser's site settings, then try again. You can also type below.",
      );
      setStatus("error");
      stoppedRef.current = true;
    }
  }, [finalizeRecording, startRecording]);

  const stop = useCallback(async () => {
    stoppedRef.current = true;
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
    if (restartTimerRef.current) window.clearTimeout(restartTimerRef.current);
    if (recorderRef.current?.state === "recording") {
      finalizingRef.current = true;
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    stopPlayback();
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    setMicLevel(0);
    setUserPartial("");
    setStatus("idle");
    callbacksRef.current.onSessionEnd?.();
  }, [stopPlayback]);

  const interrupt = useCallback(() => {
    stopPlayback();
    if (recorderRef.current?.state === "recording") void finalizeRecording();
    setStatus("listening");
  }, [finalizeRecording, stopPlayback]);

  const repeat = useCallback(() => {
    if (lastReplyRef.current) speak(lastReplyRef.current);
  }, [speak]);

  const sendText = useCallback(
    (text: string) => {
      const trimmed = text.trim();
      if (!trimmed || stoppedRef.current) return false;
      setUserPartial("");
      callbacksRef.current.onUserFinal?.(trimmed);
      void (async () => {
        try {
          setStatus("thinking");
          const reply = (await askTutor("chat", profileRef.current, trimmed)) as { answerEn?: string };
          const answer = reply.answerEn ?? "";
          if (!answer) throw new Error("The tutor returned no answer.");
          callbacksRef.current.onAssistantFinal?.(answer);
          speak(answer);
        } catch (cause) {
          const message = cause instanceof Error ? cause.message : String(cause);
          setError(message);
          setStatus("error");
        }
      })();
      return true;
    },
    [speak],
  );

  useEffect(
    () => () => {
      stoppedRef.current = true;
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      window.speechSynthesis.cancel();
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
