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
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  start: () => void; stop: () => void;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
};
type RecognitionConstructor = new () => RecognitionInstance;
function getRecognitionConstructor(): RecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionConstructor; webkitSpeechRecognition?: RecognitionConstructor };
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

async function transcribeBlob(blob: Blob, ext: string): Promise<string> {
  const form = new FormData();
  const name = `audio.${ext || "webm"}`;
  form.append("audio", blob, name);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);
  try {
    const res = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
    const data = (await res.json().catch(() => ({}))) as { text?: string; error?: string };
    if (!res.ok) throw new Error(data.error || `Transcription failed (${res.status})`);
    const text = (data.text || "").trim();
    // If the free model returns empty, try once more with a short wait;
    // some phone mics need a moment to settle.
    if (!text) {
      await new Promise(r => setTimeout(r, 800));
      const res2 = await fetch("/api/transcribe", { method: "POST", body: form, signal: controller.signal });
      const data2 = (await res2.json().catch(() => ({}))) as { text?: string; error?: string };
      if (!res2.ok) throw new Error(data2.error || `Transcription failed (${res2.status})`);
      return (data2.text || "").trim();
    }
    return text;
  } catch (e) {
    throw new Error(`STT error: ${e instanceof Error ? e.message : String(e)}`);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Voice fallback: browser SpeechRecognition when available (Chrome/Edge),
 * otherwise MediaRecorder + cloud /api/transcribe (Firefox/mobile).
 * Tutor replies always come from the cloud /api/tutor.
 */
export function useLocalVoiceTeacher(profile: LearnerProfile, callbacks: VoiceCallbacks = {}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [userPartial, setUserPartial] = useState("");
  const [assistantPartial, setAssistantPartial] = useState("");
  const [language, setLanguage] = useState("en-US");
  const [sessionId] = useState<string | null>("speech");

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
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const finalizingRef = useRef(false);
  const startRecordingRef = useRef<() => void>(() => {});
  const silenceSinceRef = useRef<number | null>(null);
  const speechDetectedRef = useRef(false);
  const maxTimerRef = useRef<number | null>(null);
  const discardRecordingRef = useRef(false);
  const sttFailuresRef = useRef(0);
  profileRef.current = profile;
  callbacksRef.current = callbacks;

  const startRecognition = useCallback(() => {
    const recognition = recognitionRef.current;
    if (!recognition || stoppedRef.current || speakingRef.current) return;
    try { recognition.start(); } catch { /* already started */ }
  }, []);

  const speak = useCallback((text: string) => {
    if (!text || stoppedRef.current) return;
    lastReplyRef.current = text;
    speakingRef.current = true;
    setStatus("speaking");
    setAssistantPartial(text);
    recognitionRef.current?.stop();
    // Stop recorder during TTS so we don't transcribe Nora's own voice / silence.
    if (recorderRef.current?.state === "recording") {
      discardRecordingRef.current = true;
      try { recorderRef.current.stop(); } catch {}
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "en-US";
    utterance.rate = profileRef.current.speakingRate;
    const finish = () => {
      speakingRef.current = false;
      setAssistantPartial("");
      if (!stoppedRef.current) {
        setStatus("listening");
        restartTimerRef.current = window.setTimeout(() => {
          if (recognitionRef.current) startRecognition();
          else startRecordingRef.current();
        }, 400);
      }
    };
    utterance.onend = finish;
    utterance.onerror = finish;
    window.speechSynthesis.speak(utterance);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startRecognition]);

  const handleUserText = useCallback(async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || stoppedRef.current) return;
    setError(null);
    setUserPartial("");
    callbacksRef.current.onUserFinal?.(trimmed);
    setStatus("thinking");
    setAssistantPartial("Thinking...");
    try {
      const data = (await askTutor("chat", profileRef.current, trimmed)) as { answerEn?: string };
      const answer = data.answerEn ?? "";
      if (!answer) throw new Error("The tutor returned no answer.");
      callbacksRef.current.onAssistantFinal?.(answer);
      speak(answer);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : String(cause);
      setError(message);
      setStatus("error");
      callbacksRef.current.onError?.(message);
    }
  }, [speak]);

  const finalizeRecording = useCallback(async () => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === "inactive" || finalizingRef.current) return;
    finalizingRef.current = true;
    setStatus("thinking");
    setAssistantPartial("Transcribing...");
    try { recorder.stop(); } catch { finalizingRef.current = false; }
  }, []);

  const startRecording = useCallback(() => {
    if (stoppedRef.current || speakingRef.current || recorderRef.current?.state === "recording") return;
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") return;
    const { mime, ext } = pickRecorderMime();
    chunksRef.current = [];
    const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (e) => { if (e.data.size > 0) chunksRef.current.push(e.data); };
    recorder.onstop = async () => {
      if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
      const actualMime = recorder.mimeType || mime || "audio/webm";
      const blob = new Blob(chunksRef.current, { type: actualMime });
      const actualExt = actualMime.includes("mp4") ? "mp4" : actualMime.includes("ogg") ? "ogg" : actualMime.includes("wav") ? "wav" : ext;
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        finalizingRef.current = false;
        return; // discarded (TTS/interrupt); next step will restart recording
      }
      try {
        // Be lenient on blob size — even a short clip should have some audio.
        // Only abort if truly empty (0 bytes), which means the recorder didn't start.
        if (blob.size <= 0) {
          setError("No audio captured. The recorder may not have started. Try again or type below.");
          setStatus("listening");
          if (!stoppedRef.current) restartTimerRef.current = window.setTimeout(startRecording, 1000);
          return;
        }
        const text = await transcribeBlob(blob, actualExt);
        if (!text) {
          setError("I couldn't understand that. Try speaking closer to the mic, or type your message below.");
          setStatus("listening");
          if (!stoppedRef.current) restartTimerRef.current = window.setTimeout(startRecording, 1000);
          return;
        }
        sttFailuresRef.current = 0;
        await handleUserText(text);
      } catch (cause) {
        const message = cause instanceof Error ? cause.message : String(cause);
        sttFailuresRef.current += 1;
        if (sttFailuresRef.current >= 2) {
          setError(`Voice transcription unavailable on this browser right now. ${message} You can type your message below.`);
          setStatus("idle");
          stoppedRef.current = true;
          if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
          if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
          streamRef.current?.getTracks().forEach((track) => track.stop());
          streamRef.current = null;
        } else {
          setError(`Voice transcription issue, retrying... (${message})`);
          setStatus("listening");
          if (!stoppedRef.current) restartTimerRef.current = window.setTimeout(startRecording, 1200);
        }
      } finally {
        finalizingRef.current = false;
      }
    };
    recorder.start();
    silenceSinceRef.current = null;
    speechDetectedRef.current = false;
    setStatus("listening");
    maxTimerRef.current = window.setTimeout(() => void finalizeRecording(), 5000);
  }, [finalizeRecording, handleUserText]);

  startRecordingRef.current = startRecording;

  const start = useCallback(async () => {
    setError(null);
    stoppedRef.current = false;
    sttFailuresRef.current = 0;

    // Mic stream is needed for both modes (visualizer + recorder fallback).
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
      streamRef.current = stream;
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
          for (const value of buffer) { const n = (value - 128) / 128; sum += n * n; }
          const level = Math.min(1, Math.sqrt(sum / buffer.length) * 4);
          setMicLevel(level);
          if (!recognitionRef.current && recorderRef.current?.state === "recording") {
            if (level > 0.005) { speechDetectedRef.current = true; silenceSinceRef.current = null; }
            else if (speechDetectedRef.current && silenceSinceRef.current === null) silenceSinceRef.current = Date.now();
            else if (silenceSinceRef.current && Date.now() - silenceSinceRef.current > 900) { silenceSinceRef.current = null; void finalizeRecording(); }
          }
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch { /* visualizer optional */ }
    } catch {
      setError("Microphone access was denied. Allow microphone permission in your browser settings, then try again. You can also type below.");
      setStatus("error");
      stoppedRef.current = true;
      return;
    }

    const Constructor = getRecognitionConstructor();
    if (Constructor) {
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
        const message = event.error === "not-allowed" || event.error === "service-not-allowed"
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
      return;
    }

    // No SpeechRecognition (Firefox/mobile): use MediaRecorder + cloud STT.
    startRecording();
  }, [finalizeRecording, handleUserText, language, startRecognition, startRecording]);

  const stop = useCallback(async () => {
    stoppedRef.current = true;
    if (restartTimerRef.current !== null) window.clearTimeout(restartTimerRef.current);
    if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    if (recorderRef.current?.state === "recording") { try { recorderRef.current.onstop = null; recorderRef.current.stop(); } catch {} }
    recorderRef.current = null;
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
    if (recognitionRef.current) { setStatus("listening"); restartTimerRef.current = window.setTimeout(startRecognition, 200); }
    else {
      if (recorderRef.current?.state === "recording") {
        discardRecordingRef.current = true;
        try { recorderRef.current.stop(); } catch {}
      }
      setStatus("listening");
      restartTimerRef.current = window.setTimeout(startRecording, 300);
    }
  }, [startRecognition, startRecording]);

  const repeat = useCallback(() => { if (lastReplyRef.current) speak(lastReplyRef.current); }, [speak]);
  const sendText = useCallback((text: string) => { if (!text.trim() || stoppedRef.current) return false; void handleUserText(text); return true; }, [handleUserText]);

  useEffect(() => () => {
    stoppedRef.current = true;
    recognitionRef.current?.stop();
    window.speechSynthesis.cancel();
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  return { status, error, micLevel, userPartial, assistantPartial, sessionId, isConnected: !stoppedRef.current, start, stop, interrupt, repeat, sendText, setLanguage, language, clearError: () => setError(null) };
}
