"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Activity, Check, Database, Download, KeyRound, LogIn, LogOut, Settings2, ShieldCheck, Trash2 } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { clearAll, getState, saveProfile, useStore } from "@/lib/store";
import { getSupabaseBrowserClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { CEFR_LEVELS, SCENARIOS, type CEFRLevel, type CorrectionMode } from "@/lib/types";
import { cn } from "@/lib/utils";

export default function SettingsPage() {
  const { profile } = useStore();
  const [saved, setSaved] = useState(false);
  const [form, setForm] = useState(profile);
  const [keyInput, setKeyInput] = useState("");
  const [hasBrowserKey, setHasBrowserKey] = useState(false);
  const [keyMessage, setKeyMessage] = useState<string | null>(null);

  useEffect(() => setForm(profile), [profile]);
  useEffect(() => {
    setHasBrowserKey(Boolean(localStorage.getItem("aiet:openaiKey")));
  }, []);

  function saveBrowserKey() {
    const key = keyInput.trim();
    if (!key.startsWith("sk-") || key.length < 20) {
      setKeyMessage("That does not look like an OpenAI key (it should start with sk-).");
      return;
    }
    const secure = window.location.protocol === "https:" ? "; Secure" : "";
    document.cookie = `aiet_key=${encodeURIComponent(key)}; Path=/; Max-Age=31536000; SameSite=Strict${secure}`;
    localStorage.setItem("aiet:openaiKey", key);
    setHasBrowserKey(true);
    setKeyInput("");
    setKeyMessage("Saved in this browser. Voice and AI features are now active.");
  }

  function clearBrowserKey() {
    document.cookie = "aiet_key=; Path=/; Max-Age=0; SameSite=Strict";
    localStorage.removeItem("aiet:openaiKey");
    setHasBrowserKey(false);
    setKeyMessage("Key removed from this browser.");
  }

  function submit() {
    saveProfile({ ...form, dailyGoalMinutes: Math.max(5, Math.min(180, Math.round(form.dailyGoalMinutes) || 30)) });
    setSaved(true);
    window.setTimeout(() => setSaved(false), 2000);
  }

  function exportData() {
    const blob = new Blob([JSON.stringify(getState(), null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lingua-os-backup-${new Date().toISOString().slice(0, 10)}.json`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Settings</h1>
        <p className="mt-1 text-sm text-muted">Tune Nora to your goals and manage your data.</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <section className="card space-y-5 p-6">
          <div className="flex items-center gap-2">
            <Settings2 size={18} className="text-brand" />
            <h2 className="text-base font-bold">Teacher preferences</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label" htmlFor="displayName">Display name</label>
              <input id="displayName" className="input" value={form.displayName} onChange={(event) => setForm({ ...form, displayName: event.target.value })} />
            </div>
            <div>
              <label className="label" htmlFor="level">English level</label>
              <select id="level" className="input" value={form.level} onChange={(event) => setForm({ ...form, level: event.target.value as CEFRLevel })}>
                {CEFR_LEVELS.map((level) => <option key={level} value={level}>{level}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="mode">Correction mode</label>
              <select id="mode" className="input" value={form.correctionMode} onChange={(event) => setForm({ ...form, correctionMode: event.target.value as CorrectionMode })}>
                <option value="gentle">Gentle — only big errors</option>
                <option value="normal">Normal — balanced</option>
                <option value="intensive">Intensive — correct everything</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="native">Native language</label>
              <select id="native" className="input" value={form.nativeLanguage} onChange={(event) => setForm({ ...form, nativeLanguage: event.target.value as "ar" | "en" | "other" })}>
                <option value="ar">Arabic</option>
                <option value="en">English</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="goal">Daily goal (minutes)</label>
              <input id="goal" type="number" min={5} max={180} className="input" value={form.dailyGoalMinutes} onChange={(event) => setForm({ ...form, dailyGoalMinutes: Number(event.target.value) })} />
            </div>
            <div>
              <label className="label" htmlFor="voice">Teacher voice</label>
              <select id="voice" className="input" value={form.voice} onChange={(event) => setForm({ ...form, voice: event.target.value })}>
                {["marin", "alloy", "echo", "fable", "onyx", "nova", "shimmer"].map((voice) => <option key={voice} value={voice}>{voice}</option>)}
              </select>
            </div>
          </div>

          <div>
            <label className="label" htmlFor="rate">Speaking speed: {form.speakingRate.toFixed(1)}×</label>
            <input id="rate" type="range" min="0.5" max="1.5" step="0.1" className="w-full accent-[var(--brand)]" value={form.speakingRate} onChange={(event) => setForm({ ...form, speakingRate: Number(event.target.value) })} />
          </div>

          <div>
            <label className="label" htmlFor="goals">Goals (comma separated)</label>
            <input id="goals" className="input" value={form.goals.join(", ")} onChange={(event) => setForm({ ...form, goals: event.target.value.split(",").map((item) => item.trim()).filter(Boolean) })} />
          </div>

          <div>
            <p className="label">Preferred scenarios</p>
            <div className="flex flex-wrap gap-2">
              {SCENARIOS.map((scenario) => (
                <button
                  key={scenario.id}
                  className={cn("chip", form.scenarios.includes(scenario.id) && "!border-brand !text-brand")}
                  onClick={() =>
                    setForm({
                      ...form,
                      scenarios: form.scenarios.includes(scenario.id)
                        ? form.scenarios.filter((item) => item !== scenario.id)
                        : [...form.scenarios, scenario.id],
                    })
                  }
                >
                  {scenario.label}
                </button>
              ))}
            </div>
          </div>

          <button className="btn btn-primary" onClick={submit}>
            {saved ? <><Check size={16} /> Saved</> : "Save preferences"}
          </button>
        </section>

        <div className="space-y-6">
          <section className="card p-6">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold">Appearance</h2>
              <ThemeToggle />
            </div>
            <p className="mt-2 text-xs text-muted">Light and dark themes follow your choice on every device.</p>
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-base font-bold"><Database size={18} className="text-brand" /> Data & sync</h2>
            <div className="mt-4 space-y-2 text-sm">
              <p className="flex items-center justify-between">
                <span className="text-muted">Local offline storage</span>
                <span className="flex items-center gap-1 text-success"><Check size={14} /> Active</span>
              </p>
              <p className="flex items-center justify-between">
                <span className="text-muted">Supabase cloud sync</span>
                <span className={cn("flex items-center gap-1", isSupabaseConfigured() ? "text-success" : "text-warning")}>
                  {isSupabaseConfigured() ? <Check size={14} /> : <ShieldCheck size={14} />}
                  {isSupabaseConfigured() ? "Configured" : "Guest mode"}
                </span>
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button className="btn btn-ghost" onClick={exportData}><Download size={15} /> Export JSON</button>
              <button
                className="btn btn-danger"
                onClick={() => {
                  if (window.confirm("Delete all local learning data? This cannot be undone.")) clearAll();
                }}
              >
                <Trash2 size={15} /> Clear data
              </button>
            </div>
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-base font-bold">
              <KeyRound size={18} className="text-brand" /> AI key (personal device)
            </h2>
            <p className="mt-2 text-xs text-muted">
              On the hosted app you can paste your own OpenAI key here. It is stored only in this browser and sent to our server over HTTPS — no redeploy needed.
            </p>
            {hasBrowserKey ? (
              <div className="mt-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-success">
                  <Check size={15} /> Key saved in this browser
                </p>
                <button className="btn btn-danger mt-3" onClick={clearBrowserKey}>Remove key</button>
              </div>
            ) : (
              <div className="mt-4 space-y-2">
                <input
                  className="input"
                  type="password"
                  placeholder="sk-proj-…"
                  value={keyInput}
                  onChange={(event) => setKeyInput(event.target.value)}
                  autoComplete="off"
                />
                <button className="btn btn-primary w-full" onClick={saveBrowserKey}>Save AI key</button>
              </div>
            )}
            {keyMessage && <p className="mt-2 text-xs text-muted">{keyMessage}</p>}
            <p className="mt-3 text-[11px] text-muted">
              Prefer server-side setup? Add <code>OPENAI_API_KEY</code> to Vercel environment variables instead.
            </p>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold">Account</h2>
            <AuthPanel />
          </section>

          <section className="card p-6">
            <h2 className="flex items-center gap-2 text-base font-bold"><Activity size={18} className="text-brand" /> Voice diagnostics</h2>
            <p className="mt-2 text-xs text-muted">Test microphone, speech recognition, backend, AI, TTS and playback — then export a report.</p>
            <Link href="/settings/diagnostics" className="btn btn-ghost mt-4">Open diagnostic center</Link>
          </section>

          <section className="card p-6">
            <h2 className="text-base font-bold">Administration</h2>
            <p className="mt-2 text-xs text-muted">Provider settings, usage statistics and cost monitoring.</p>
            <Link href="/admin" className="btn btn-ghost mt-4">Open admin dashboard</Link>
          </section>
        </div>
      </div>
    </div>
  );
}

function AuthPanel() {
  const [email, setEmail] = useState("");
  const [user, setUser] = useState<{ email?: string } | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const configured = isSupabaseConfigured();

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    void client.auth.getUser().then(({ data }) => setUser(data.user)).catch(() => undefined);
  }, []);

  if (!configured) {
    return <p className="mt-3 text-sm text-muted">Supabase is not configured — you are using guest mode with local storage.</p>;
  }

  async function signIn() {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    try {
      const { error } = await client.auth.signInWithOtp({ email, options: { emailRedirectTo: `${window.location.origin}/auth/callback` } });
      setMessage(error ? error.message : "Check your email for a magic link.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Sign-in failed.");
    }
  }

  async function signOut() {
    const client = getSupabaseBrowserClient();
    try {
      await client?.auth.signOut();
      setUser(null);
      setMessage("Signed out.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Sign-out failed.");
    }
  }

  return (
    <div className="mt-3 space-y-3">
      {user ? (
        <>
          <p className="text-sm">Signed in as <strong>{user.email}</strong></p>
          <button className="btn btn-ghost" onClick={signOut}><LogOut size={15} /> Sign out</button>
        </>
      ) : (
        <>
          <input className="input" type="email" placeholder="you@example.com" value={email} onChange={(event) => setEmail(event.target.value)} />
          <button className="btn btn-primary" onClick={signIn}><LogIn size={15} /> Email me a sign-in link</button>
        </>
      )}
      {message && <p className="text-xs text-muted">{message}</p>}
    </div>
  );
}
