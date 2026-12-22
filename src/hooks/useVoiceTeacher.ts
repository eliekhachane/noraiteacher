"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { LearnerProfile } from "@/lib/types";

export type VoiceStatus =
  | "idle"
  | "connecting"
  | "connected"
  | "listening"
  | "thinking"
  | "speaking"
  | "ending"
  | "error";

export interface VoiceCallbacks {
  onUserFinal?: (text: string) => void;
  onAssistantFinal?: (text: string) => void;
  onSpeechStart?: () => void;
  onSpeechStop?: () => void;
  onError?: (message: string) => void;
  onSessionEnd?: (usage?: unknown) => void;
}

interface ServerSessionResponse {
  sdp?: string;
  sessionId?: string;
  mode?: string;
  error?: string;
  code?: string;
}

const READY_EVENTS = new Set(["session.created", "session.started", "session.ready"]);

export function useVoiceTeacher(profile: LearnerProfile, callbacks: VoiceCallbacks = {}) {
  const [status, setStatus] = useState<VoiceStatus>("idle");
  const [error, setError] = useState<string | null>(null);
  const [micLevel, setMicLevel] = useState(0);
  const [userPartial, setUserPartial] = useState("");
  const [assistantPartial, setAssistantPartial] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);

  const peerRef = useRef<RTCPeerConnection | null>(null);
  const dataChannelRef = useRef<RTCDataChannel | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const readyRef = useRef(false);
  const closingRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const assistantSpeakingRef = useRef(false);
  const assistantPartialRef = useRef("");
  const stopTimerRef = useRef<number | null>(null);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;

  const cleanup = useCallback(() => {
    if (stopTimerRef.current !== null) {
      window.clearTimeout(stopTimerRef.current);
      stopTimerRef.current = null;
    }
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    micStreamRef.current?.getTracks().forEach((track) => track.stop());
    micStreamRef.current = null;
    remoteStreamRef.current = null;
    const channel = dataChannelRef.current;
    dataChannelRef.current = null;
    try {
      channel?.close();
    } catch {
      /* ignore */
    }
    peerRef.current?.close();
    peerRef.current = null;
    if (audioElRef.current) {
      audioElRef.current.pause();
      audioElRef.current.srcObject = null;
      audioElRef.current.remove();
      audioElRef.current = null;
    }
    void audioContextRef.current?.close().catch(() => undefined);
    audioContextRef.current = null;
    readyRef.current = false;
    closingRef.current = false;
    assistantSpeakingRef.current = false;
    assistantPartialRef.current = "";
    setUserPartial("");
    setAssistantPartial("");
    setMicLevel(0);
    setSessionId(null);
    setStatus("idle");
  }, []);

  const sendEvent = useCallback((event: Record<string, unknown>) => {
    const channel = dataChannelRef.current;
    if (channel?.readyState === "open") channel.send(JSON.stringify(event));
  }, []);

  const playRemote = useCallback(() => {
    const el = audioElRef.current;
    const stream = remoteStreamRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => {
        /* Autoplay may require a click on the audio controls. */
      });
    }
  }, []);

  const handleEvent = useCallback(
    (event: Record<string, unknown>) => {
      const type = String(event.type ?? "");

      if (READY_EVENTS.has(type)) {
        if (!readyRef.current) {
          readyRef.current = true;
          setStatus("listening");
          setSessionId(String((event.session as { id?: string } | undefined)?.id ?? ""));
          // Server-side voice activity detection for natural turn-taking.
          sendEvent({
            type: "session.update",
            session: {
              turn_detection: {
                type: "server_vad",
                threshold: 0.5,
                prefix_padding_ms: 300,
                silence_duration_ms: 700,
              },
            },
          });
        }
        return;
      }

      if (type === "session.closed") {
        callbacksRef.current.onSessionEnd?.(event.usage);
        cleanup();
        return;
      }

      if (type === "error" || type === "session.error") {
        const message =
          (event.error as { message?: string } | undefined)?.message ??
          (typeof event.message === "string" ? event.message : "Voice session error");
        setError(message);
        setStatus("error");
        callbacksRef.current.onError?.(message);
        return;
      }

      if (type === "input_audio_buffer.speech_started") {
        // User barge-in: interrupt current assistant playback.
        if (assistantSpeakingRef.current) sendEvent({ type: "response.cancel" });
        assistantSpeakingRef.current = false;
        const el = audioElRef.current;
        if (el) {
          el.pause();
          el.srcObject = null;
        }
        setAssistantPartial("");
        setStatus("listening");
        callbacksRef.current.onSpeechStart?.();
        return;
      }

      if (type === "input_audio_buffer.speech_stopped") {
        callbacksRef.current.onSpeechStop?.();
        setStatus("thinking");
        return;
      }

      if (
        type === "conversation.item.input_audio_transcription.delta" ||
        type === "input_audio_transcription.delta"
      ) {
        const delta = typeof event.delta === "string" ? event.delta : "";
        if (delta) setUserPartial((previous) => previous + delta);
        return;
      }

      if (
        type === "conversation.item.input_audio_transcription.completed" ||
        type === "conversation.item.input_audio_transcription.done"
      ) {
        const text =
          (typeof event.transcript === "string" ? event.transcript : "") ||
          (typeof event.text === "string" ? event.text : "") ||
          "";
        if (text.trim()) {
          setUserPartial("");
          callbacksRef.current.onUserFinal?.(text.trim());
        }
        return;
      }

      if (
        type === "response.audio_transcript.delta" ||
        type === "response.output_text.delta" ||
        type === "response.text.delta"
      ) {
        const delta = typeof event.delta === "string" ? event.delta : "";
        if (delta) {
          assistantSpeakingRef.current = true;
          playRemote();
          setStatus("speaking");
          assistantPartialRef.current += delta;
          setAssistantPartial((previous) => previous + delta);
        }
        return;
      }

      if (
        type === "response.audio_transcript.done" ||
        type === "response.output_text.done"
      ) {
        const text =
          (typeof event.transcript === "string" ? event.transcript : "") ||
          (typeof event.text === "string" ? event.text : "") ||
          "";
        const final = text.trim() || assistantPartialRef.current.trim();
        if (final) {
          assistantPartialRef.current = "";
          setAssistantPartial("");
          callbacksRef.current.onAssistantFinal?.(final);
        }
        assistantSpeakingRef.current = false;
        setStatus("listening");
        return;
      }

      if (type === "response.created" || type === "response.done") {
        if (type === "response.created") setStatus("thinking");
        return;
      }

      if (type === "conversation.item.created" || type === "session.updated") {
        return;
      }

      // Unknown provider events are ignored on purpose - providers add events
      // over time and the UI should not break on a new event type.
    },
    [cleanup, playRemote, sendEvent],
  );

  const start = useCallback(async (): Promise<boolean> => {
    if (peerRef.current || closingRef.current) return false;
    setError(null);
    closingRef.current = false;
    setStatus("connecting");

    let peer: RTCPeerConnection | null = null;
    let mic: MediaStream | null = null;

    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("Microphone access is unavailable. Use HTTPS or localhost and a supported browser.");
      }
      let micTimeout: number | undefined;
      mic = await Promise.race([
        navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
        }),
        new Promise<never>((_, reject) => {
          micTimeout = window.setTimeout(
            () => reject(new Error("Microphone permission was not granted. Allow microphone access and try again.")),
            15000,
          );
        }),
      ]);
      window.clearTimeout(micTimeout);
      micStreamRef.current = mic;

      peer = new RTCPeerConnection();
      peerRef.current = peer;
      for (const track of mic.getAudioTracks()) peer.addTrack(track, mic);

      const audio = document.createElement("audio");
      audio.autoplay = true;
      document.body.appendChild(audio);
      audioElRef.current = audio;

      peer.addEventListener("track", (event) => {
        remoteStreamRef.current = event.streams[0] ?? new MediaStream([event.track]);
        playRemote();
      });

      const channel = peer.createDataChannel("oai-events");
      dataChannelRef.current = channel;
      channel.addEventListener("message", (message) => {
        try {
          handleEvent(JSON.parse(String(message.data)) as Record<string, unknown>);
        } catch {
          /* ignore malformed events */
        }
      });
      channel.addEventListener("close", () => {
        if (!closingRef.current && peerRef.current) {
          setError("Voice connection closed unexpectedly.");
          cleanup();
        }
      });

      const offer = await peer.createOffer();
      await peer.setLocalDescription(offer);
      if (peer.iceGatheringState !== "complete") {
        await new Promise<void>((resolve, reject) => {
          const timeout = window.setTimeout(() => {
            peer?.removeEventListener("icegatheringstatechange", onState);
            reject(new Error("Timed out gathering network candidates."));
          }, 10000);
          function onState() {
            if (peer?.iceGatheringState !== "complete") return;
            window.clearTimeout(timeout);
            peer?.removeEventListener("icegatheringstatechange", onState);
            resolve();
          }
          peer?.addEventListener("icegatheringstatechange", onState);
          onState();
        });
      }

      const response = await fetch("/api/realtime/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sdp: peer.localDescription?.sdp, profile }),
      });
      const data = (await response.json()) as ServerSessionResponse;
      if (!response.ok || !data.sdp) throw new Error(data.error ?? "Could not start the voice session.");

      await peer.setRemoteDescription({ type: "answer", sdp: data.sdp });
      setSessionId(data.sessionId ?? null);

      // Mic level meter for the voice visualizer.
      try {
        const context = new AudioContext();
        audioContextRef.current = context;
        const source = context.createMediaStreamSource(mic);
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
        /* Visualizer is optional. */
      }
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setStatus("error");
      callbacksRef.current.onError?.(cause instanceof Error ? cause.message : String(cause));
      cleanup();
      return false;
    }
  }, [cleanup, handleEvent, micStreamRef, peerRef, playRemote, profile]);

  const stop = useCallback(async () => {
    if (!peerRef.current) return;
    closingRef.current = true;
    setStatus("ending");
    sendEvent({ type: "session.close" });
    // Keep media alive briefly so final usage can arrive, then force cleanup.
    stopTimerRef.current = window.setTimeout(() => cleanup(), 2500);
  }, [cleanup, sendEvent]);

  const interrupt = useCallback(() => {
    sendEvent({ type: "response.cancel" });
    assistantSpeakingRef.current = false;
    const el = audioElRef.current;
    if (el) {
      el.pause();
      el.srcObject = null;
    }
    setAssistantPartial("");
    setStatus("listening");
  }, [sendEvent]);

  const repeat = useCallback(() => {
    sendEvent({
      type: "response.create",
      response: { instructions: "Repeat your previous response verbatim, with the same words and tone." },
    });
  }, [sendEvent]);

  const sendText = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed || !readyRef.current) return false;
    sendEvent({
      type: "conversation.item.create",
      item: {
        type: "message",
        role: "user",
        content: [{ type: "input_text", text: trimmed }],
      },
    });
    sendEvent({ type: "response.create" });
    return true;
  }, [sendEvent]);

  useEffect(() => cleanup, [cleanup]);

  return {
    status,
    error,
    micLevel,
    userPartial,
    assistantPartial,
    sessionId,
    isConnected: readyRef.current,
    start,
    stop,
    interrupt,
    repeat,
    sendText,
    clearError: () => setError(null),
  };
}
