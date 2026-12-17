"use client";

import { useState } from "react";
import { Clapperboard, Loader2, Send, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const SIMS = [
  { id: "interview", title: "Job interview", role: "Hiring manager", starter: "Tell me about yourself and why you want this role.", goal: "Answer clearly and professionally." },
  { id: "airport", title: "Airport check-in", role: "Airline agent", starter: "Good morning. May I see your passport and booking reference?", goal: "Handle travel questions calmly." },
  { id: "meeting", title: "Work meeting", role: "Team lead", starter: "Can you give us a quick update on your progress?", goal: "Give a clear status update." },
  { id: "restaurant", title: "Restaurant", role: "Server", starter: "Welcome! Do you have a reservation, and how many people are in your party?", goal: "Order and respond naturally." },
  { id: "support", title: "Customer support", role: "Support agent", starter: "I'm sorry to hear there's an issue. Can you describe what happened?", goal: "Explain a problem politely." },
];

export default function SimulationsPage() {
  const { profile } = useStore();
  const [sim, setSim] = useState(SIMS[0]);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Array<{role:"you"|"nora"; text:string}>>([{role:"nora", text: SIMS[0].starter}]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function pick(next: typeof SIMS[0]) {
    setSim(next);
    setTurns([{role:"nora", text: next.starter}]);
    setInput("");
    setError(null);
  }

  async function send() {
    const text = input.trim();
    if (!text) return;
    setInput("");
    const nextTurns = [...turns, {role:"you" as const, text}];
    setTurns(nextTurns);
    setBusy(true); setError(null);
    try {
      const prompt = `Roleplay simulation: ${sim.title}. You are ${sim.role}. Learner level: ${profile.level}. Goal: ${sim.goal}. Reply as the role in 1-3 short sentences, then add a tiny coaching hint in parentheses if needed. Conversation so far:\n${nextTurns.map(t=>`${t.role==='you'?'Learner':'Nora'}: ${t.text}`).join("\n")}\nNora:`;
      const data = await askTutor("chat", profile, prompt) as { answerEn?: string };
      setTurns((prev) => [...prev, {role:"nora", text: data.answerEn || "Could you say that again, please?"}]);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    finally { setBusy(false); }
  }

  return (
    <ProfileGate>
      <div className="space-y-6">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Academy</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Real-Life Simulations</h1>
          <p className="mt-1 text-sm text-muted">Practice realistic situations with Nora playing the right role.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {SIMS.map((s) => (
            <button key={s.id} className={`chip ${sim.id===s.id?"!border-brand !text-brand":""}`} onClick={() => pick(s)}>{s.title}</button>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <section className="card p-6">
            <div className="flex items-center gap-2 text-brand"><Clapperboard size={18}/><h2 className="font-bold">{sim.title}</h2></div>
            <dl className="mt-4 space-y-3 text-sm">
              <div><dt className="label">Nora's role</dt><dd>{sim.role}</dd></div>
              <div><dt className="label">Your goal</dt><dd>{sim.goal}</dd></div>
              <div><dt className="label">Level</dt><dd>{profile.level}</dd></div>
            </dl>
            <p className="mt-5 rounded-2xl border border-border bg-surface2/60 p-4 text-xs text-muted">Tip: answer out loud first, then type your answer. Use Nora Live for full voice practice.</p>
          </section>
          <section className="card flex min-h-[420px] flex-col p-6">
            <h2 className="font-bold">Simulation chat</h2>
            <div className="mt-4 flex-1 space-y-3 overflow-y-auto">
              {turns.map((t, i) => (
                <div key={i} className={`rounded-2xl border p-3 text-sm ${t.role==='you' ? 'ml-8 border-brand/25 bg-brand/10' : 'mr-8 border-cyanx/25 bg-cyanx/10'}`}>
                  <p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">{t.role==='you'?'You':'Nora'}</p>
                  <p>{t.text}</p>
                </div>
              ))}
              {busy && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin"/> Nora is replying...</p>}
            </div>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
            <form className="mt-4 flex gap-2" onSubmit={(e)=>{e.preventDefault(); void send();}}>
              <input className="input" value={input} onChange={(e)=>setInput(e.target.value)} placeholder="Type your response..." />
              <button className="btn btn-primary !px-3" type="submit" disabled={busy || !input.trim()}><Send size={16}/></button>
            </form>
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
