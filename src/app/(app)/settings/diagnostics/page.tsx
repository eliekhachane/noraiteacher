"use client";

import { useCallback, useState } from "react";
import Link from "next/link";
import { Activity, AlertTriangle, CheckCircle2, Download, Loader2, Play, XCircle } from "lucide-react";
import { getLastVoiceDiagnostics } from "@/hooks/useLocalVoiceTeacher";
import { cn } from "@/lib/utils";

type Status = "PASS" | "FAIL" | "NOT TESTED";
interface TestResult {
  name: string;
  status: Status;
  detail: string;
  latencyMs?: number;
}

const initial: TestResult[] = [
  { name: "Browser & platform", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Secure context (HTTPS)", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Microphone API", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Microphone permission", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Audio capture (MediaRecorder)", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Native speech recognition", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Backend connectivity", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "AI provider response", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Text-to-speech endpoint", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Browser speech synthesis", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Audio playback", status: "NOT TESTED", detail: "Not tested yet" },
  { name: "Network", status: "NOT TESTED", detail: "Not tested yet" },
];

function detectBrowser(): { browser: string; os: string } {
  if (typeof navigator === "undefined") return { browser: "Unknown", os: "Unknown" };
  const ua = navigator.userAgent;
  const browser = /Edg\//.test(ua) ? "Edge" : /Firefox\//.test(ua) ? "Firefox" : /Chrome\//.test(ua) ? "Chrome" : /Safari\//.test(ua) ? "Safari" : "Unknown";
  const os = /Windows/.test(ua) ? "Windows" : /Android/.test(ua) ? "Android" : /iPhone|iPad|iOS/.test(ua) ? "iOS" : /Mac OS X/.test(ua) ? "macOS" : /Linux/.test(ua) ? "Linux" : "Unknown";
  return { browser, os };
}

function setResult(results: TestResult[], name: string, status: Status, detail: string, latencyMs?: number) {
  const index = results.findIndex((r) => r.name === name);
  if (index >= 0) results[index] = { name, status, detail, latencyMs };
}

async function timed<T>(fn: () => Promise<T>): Promise<{ value?: T; ms: number }> {
  const start = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - start };
}

export default function DiagnosticsPage() {
  const [results, setResults] = useState<TestResult[]>(initial);
  const [running, setRunning] = useState(false);
  const [finishedAt, setFinishedAt] = useState<string | null>(null);
  const [liveVoice, setLiveVoice] = useState(() => getLastVoiceDiagnostics());

  const runDiagnostic = useCallback(async () => {
    setRunning(true);
    setFinishedAt(null);
    setLiveVoice(getLastVoiceDiagnostics());
    const next = initial.map((r) => ({ ...r }));
    setResults(next);
    const commit = () => setResults([...next]);
    try {

    // 1. Browser & platform
    const { browser, os } = detectBrowser();
    setResult(next, "Browser & platform", "PASS", `${browser} on ${os} (UA: ${navigator.userAgent.slice(0, 90)})`);
    commit();

    // 2. Secure context
    const secure = window.isSecureContext;
    setResult(next, "Secure context (HTTPS)", secure ? "PASS" : "FAIL", secure ? "isSecureContext = true" : "Microphone requires HTTPS or localhost");
    commit();

    // 3. Microphone API
    const hasMicApi = Boolean(navigator.mediaDevices?.getUserMedia);
    setResult(next, "Microphone API", hasMicApi ? "PASS" : "FAIL", hasMicApi ? "getUserMedia available" : "navigator.mediaDevices.getUserMedia missing");
    commit();

    // 4. Permission
    try {
      const permission = await navigator.permissions.query({ name: "microphone" as PermissionName });
      setResult(next, "Microphone permission", permission.state === "granted" ? "PASS" : permission.state === "denied" ? "FAIL" : "NOT TESTED", `Permission state: ${permission.state}`);
    } catch {
      setResult(next, "Microphone permission", "NOT TESTED", "Permission API unavailable on this browser");
    }
    commit();

    // 5. Audio capture
    if (hasMicApi) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const { mime } = (() => {
          const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
          for (const m of candidates) if (MediaRecorder.isTypeSupported(m)) return { mime: m };
          return { mime: "" };
        })();
        const chunks: Blob[] = [];
        const recorder = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
        recorder.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
        await new Promise<void>((resolve) => {
          recorder.onstop = () => resolve();
          recorder.start(100);
          setTimeout(() => recorder.stop(), 1200);
        });
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(chunks, { type: recorder.mimeType || mime || "audio/webm" });
        setResult(next, "Audio capture (MediaRecorder)", blob.size > 0 ? "PASS" : "FAIL", `${blob.size} bytes captured, MIME ${recorder.mimeType || mime || "default"}, format ${mime || "default"}`);
      } catch (e) {
        setResult(next, "Audio capture (MediaRecorder)", "FAIL", e instanceof Error ? e.message : String(e));
      }
    } else {
      setResult(next, "Audio capture (MediaRecorder)", "NOT TESTED", "Microphone API unavailable");
    }
    commit();

    // 6. Native speech recognition
    const w = window as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
    const hasNative = Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
    setResult(next, "Native speech recognition", hasNative ? "PASS" : "NOT TESTED", hasNative ? "Web Speech API present — Chrome/Edge can transcribe directly" : "Not available — cloud STT will be used");
    commit();

    // 7. Backend connectivity
    try {
      const { value, ms } = await timed(() => fetch("/api/health").then((r) => r.json()));
      const features = (value as { features?: { provider?: string } })?.features;
      setResult(next, "Backend connectivity", "PASS", `Connected, provider: ${features?.provider ?? "unknown"}`, ms);
    } catch (e) {
      setResult(next, "Backend connectivity", "FAIL", e instanceof Error ? e.message : String(e));
    }
    commit();

    // 8. AI provider response
    try {
      const profile = { displayName: "Diagnostic", level: "A2", correctionMode: "normal", nativeLanguage: "ar", dailyGoalMinutes: 30, goals: ["Speak"], voice: "marin", speakingRate: 1, scenarios: ["everyday"], onboarded: true };
      const { value, ms } = await timed(() =>
        fetch("/api/tutor", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ task: "chat", profile, input: "Reply with exactly: diagnostic ok" }) }).then((r) => r.json()),
      );
      const answer = (value as { result?: { answerEn?: string }; error?: string })?.result?.answerEn;
      setResult(next, "AI provider response", answer ? "PASS" : "FAIL", answer ? `Reply: ${answer.slice(0, 80)}` : (value as { error?: string })?.error || "No answer returned", ms);
    } catch (e) {
      setResult(next, "AI provider response", "FAIL", e instanceof Error ? e.message : String(e));
    }
    commit();

    // 9. TTS endpoint
    try {
      const { value, ms } = await timed(async () => {
        const res = await fetch("/api/tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: "Hello, this is a diagnostic.", voice: "alloy" }) });
        if (!res.ok) throw new Error(`TTS HTTP ${res.status}`);
        const blob = await res.blob();
        return blob.size;
      });
      setResult(next, "Text-to-speech endpoint", value !== undefined && value > 0 ? "PASS" : "FAIL", `${value ?? 0} bytes of audio returned`, ms);
    } catch (e) {
      setResult(next, "Text-to-speech endpoint", "FAIL", e instanceof Error ? e.message : String(e));
    }
    commit();

    // 10. Browser speech synthesis
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    const voices = synth?.getVoices() ?? [];
    setResult(next, "Browser speech synthesis", voices.length > 0 ? "PASS" : "NOT TESTED", voices.length > 0 ? `${voices.length} voices available` : "No installed voices — server TTS fallback will be used");
    commit();

    // 11. Audio playback (browser TTS with watchdog)
    if (synth && typeof SpeechSynthesisUtterance !== "undefined") {
      try {
        const outcome = await new Promise<Status>((resolve) => {
          const utterance = new SpeechSynthesisUtterance("Diagnostic audio check");
          utterance.lang = "en-US";
          let done = false;
          const finish = (ok: boolean) => {
            if (done) return;
            done = true;
            resolve(ok ? "PASS" : "FAIL");
          };
          utterance.onend = () => finish(true);
          utterance.onerror = () => finish(false);
          synth.cancel();
          synth.speak(utterance);
          setTimeout(() => finish(false), 4000);
        });
        setResult(next, "Audio playback", outcome, outcome === "PASS" ? "Speech completed" : "Speech did not complete within 4 seconds");
      } catch (e) {
        setResult(next, "Audio playback", "FAIL", e instanceof Error ? e.message : String(e));
      }
    } else {
      setResult(next, "Audio playback", "NOT TESTED", "Speech synthesis API unavailable");
    }
    commit();

    // 12. Network
    setResult(next, "Network", navigator.onLine ? "PASS" : "FAIL", navigator.onLine ? "Online" : "Offline");
    commit();

    } catch (cause) {
      setResult(next, "Backend connectivity", "FAIL", cause instanceof Error ? cause.message : String(cause));
      commit();
    } finally {
      setFinishedAt(new Date().toISOString());
      setRunning(false);
    }
  }, []);

  function exportReport() {
    const report = {
      generatedAt: new Date().toISOString(),
      browser: detectBrowser(),
      secureContext: window.isSecureContext,
      online: navigator.onLine,
      results: results.map(({ name, status, detail, latencyMs }) => ({ name, status, detail, latencyMs })),
      lastVoiceSession: liveVoice,
      note: "Contains no API keys or tokens. Diagnostic details include browser info and your last spoken transcript; review before sharing.",
    };
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `nora-voice-diagnostic-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const passes = results.filter((r) => r.status === "PASS").length;
  const fails = results.filter((r) => r.status === "FAIL").length;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Voice Diagnostic Center</h1>
        <p className="mt-1 text-sm text-muted">Run real tests of every voice component. No simulated or mocked results.</p>
      </div>

      <section className="card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold"><Activity size={18} className="text-brand" /> Complete voice diagnostic</h2>
            <p className="mt-1 text-xs text-muted">Tests microphone, capture, recognition, backend, AI, TTS, playback and network.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-primary" onClick={() => void runDiagnostic()} disabled={running}>
              {running ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />}
              {running ? "Running..." : "Run complete voice diagnostic"}
            </button>
            <button className="btn btn-ghost" onClick={exportReport} disabled={running}><Download size={16} /> Export report</button>
          </div>
        </div>
        {finishedAt && (
          <p className="mt-3 text-xs text-muted">
            Last run: {finishedAt} · <span className="text-success">{passes} passed</span> · <span className="text-accent">{fails} failed</span>
          </p>
        )}
      </section>

      <section className="card overflow-hidden">
        <div className="grid grid-cols-[1fr_auto] gap-4 border-b border-border px-5 py-3 text-xs font-bold uppercase tracking-wider text-muted sm:grid-cols-[1fr_120px_1fr_90px]">
          <span>Component</span><span className="hidden sm:block">Status</span><span className="hidden sm:block">Details</span><span className="hidden sm:block">Latency</span>
        </div>
        <div className="divide-y divide-border">
          {results.map((r) => (
            <div key={r.name} className="grid grid-cols-[1fr_auto] gap-4 px-5 py-3 text-sm sm:grid-cols-[1fr_120px_1fr_90px]">
              <span className="font-medium">{r.name}</span>
              <span className={cn("flex items-center gap-1 font-bold", r.status === "PASS" ? "text-success" : r.status === "FAIL" ? "text-accent" : "text-muted")}>
                {r.status === "PASS" ? <CheckCircle2 size={14} /> : r.status === "FAIL" ? <XCircle size={14} /> : <AlertTriangle size={14} />}
                {r.status}
              </span>
              <span className="col-span-2 text-xs text-muted sm:col-span-1">{r.detail}</span>
              <span className="hidden text-xs text-muted sm:block">{r.latencyMs != null ? `${r.latencyMs} ms` : "—"}</span>
            </div>
          ))}
        </div>
      </section>

      {liveVoice.timestamp > 0 && (
        <section className="card p-5">
          <h2 className="text-sm font-bold">Last live voice session</h2>
          <div className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <p><span className="text-muted">Phase:</span> <strong>{liveVoice.phase}</strong></p>
            <p><span className="text-muted">Recognition:</span> {liveVoice.engine}</p>
            <p><span className="text-muted">Speech output:</span> {liveVoice.ttsEngine}</p>
            <p><span className="text-muted">AI latency:</span> {liveVoice.lastLatencyMs != null ? `${liveVoice.lastLatencyMs} ms` : "—"}</p>
            <p><span className="text-muted">Last heard:</span> {liveVoice.lastTranscript || "—"}</p>
            <p><span className="text-muted">Last error:</span> {liveVoice.lastError ? `${liveVoice.lastErrorCategory}: ${liveVoice.lastError}` : "none"}</p>
          </div>
        </section>
      )}

      <div className="flex flex-wrap gap-3">
        <Link href="/speak" className="btn btn-primary">Open Nora Live</Link>
        <Link href="/settings" className="btn btn-ghost">Back to settings</Link>
      </div>
    </div>
  );
}
