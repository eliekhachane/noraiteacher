"use client";
import { useState } from "react";
import { Loader2, Send, UserRound } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const CHARACTERS = [
  { id: "emma", name: "Emma", role: "Friendly barista", intro: "Hi! Welcome to our café. What can I get for you today?" },
  { id: "james", name: "James", role: "Job interviewer", intro: "Hello, thanks for coming in. Can you tell me a bit about yourself?" },
  { id: "sara", name: "Sara", role: "Travel guide", intro: "Welcome! Are you ready to explore the city? What would you like to see first?" },
  { id: "alex", name: "Alex", role: "Tech colleague", intro: "Hey! How's the project going? Any blockers I can help with?" },
];

export default function CharactersPage() {
  const { profile } = useStore();
  const [char, setChar] = useState(CHARACTERS[0]);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Array<{role:"you"|"nora";text:string}>>([{role:"nora",text:CHARACTERS[0].intro}]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function pick(c: typeof CHARACTERS[0]) { setChar(c); setTurns([{role:"nora",text:c.intro}]); setInput(""); setError(null); }
  async function send() {
    const text = input.trim(); if (!text) return; setInput(""); const next=[...turns,{role:"you" as const,text}]; setTurns(next); setBusy(true); setError(null);
    try {
      const prompt = `Character roleplay. You are ${char.name}, a ${char.role}. Stay in character. Keep replies short (1-3 sentences), natural, and helpful for English learning at ${profile.level}. Conversation:\n${next.map(t=>`${t.role==='you'?'Learner':char.name}: ${t.text}`).join("\n")}\n${char.name}:`;
      const data = await askTutor("chat", profile, prompt) as {answerEn?:string};
      setTurns((p)=>[...p,{role:"nora",text:data.answerEn || "Could you say that again?"}]);
    } catch(e){ setError(e instanceof Error?e.message:String(e)); } finally { setBusy(false); }
  }
  return (
    <ProfileGate>
      <div className="space-y-6">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Mode</p><h1 className="mt-2 text-2xl font-extrabold">Characters</h1><p className="mt-1 text-sm text-muted">Practice English by talking to different AI characters.</p></div>
        <div className="flex flex-wrap gap-2">{CHARACTERS.map(c=>(<button key={c.id} className={`chip ${char.id===c.id?"!border-brand !text-brand":""}`} onClick={()=>pick(c)}>{c.name} · {c.role}</button>))}</div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
          <section className="card p-6"><div className="flex items-center gap-2 text-brand"><UserRound size={18}/><h2 className="font-bold">{char.name}</h2></div><p className="mt-2 text-sm text-muted">{char.role}</p><p className="mt-4 rounded-2xl border border-border bg-surface2/60 p-4 text-sm">{char.intro}</p></section>
          <section className="card flex min-h-[420px] flex-col p-6"><h2 className="font-bold">Chat with {char.name}</h2>
            <div className="mt-4 flex-1 space-y-3 overflow-y-auto">{turns.map((t,i)=>(<div key={i} className={`rounded-2xl border p-3 text-sm ${t.role==='you'?'ml-8 border-brand/25 bg-brand/10':'mr-8 border-cyanx/25 bg-cyanx/10'}`}><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">{t.role==='you'?'You':char.name}</p><p>{t.text}</p></div>))}{busy && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin"/> {char.name} is typing...</p>}</div>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
            <form className="mt-4 flex gap-2" onSubmit={(e)=>{e.preventDefault(); void send();}}><input className="input" value={input} onChange={e=>setInput(e.target.value)} placeholder={`Reply to ${char.name}...`}/><button className="btn btn-primary !px-3" type="submit" disabled={busy||!input.trim()}><Send size={16}/></button></form>
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
