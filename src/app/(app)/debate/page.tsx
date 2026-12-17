"use client";
import { useState } from "react";
import { Loader2, Send, Swords } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const TOPICS = [
  "Remote work is better than office work.",
  "AI will improve education.",
  "Learning English is more important than learning programming.",
  "Travel is the best way to learn a language.",
];

export default function DebatePage() {
  const { profile } = useStore();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Array<{role:"you"|"nora";text:string}>>([{role:"nora",text:`Let's debate: "${TOPICS[0]}" Do you agree or disagree? Why?`}]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function pick(t:string){ setTopic(t); setTurns([{role:"nora",text:`Let's debate: "${t}" Do you agree or disagree? Why?`}]); setInput(""); setError(null); }
  async function send() {
    const text=input.trim(); if(!text) return; setInput(""); const next=[...turns,{role:"you" as const,text}]; setTurns(next); setBusy(true); setError(null);
    try {
      const prompt=`Debate coach mode. Topic: ${topic}. The learner is practicing English (${profile.level}). Challenge their argument politely, ask one follow-up question, and keep response to 2-4 sentences. Conversation:\n${next.map(t=>`${t.role==='you'?'Learner':'Nora'}: ${t.text}`).join("\n")}\nNora:`;
      const data = await askTutor("chat", profile, prompt) as {answerEn?:string};
      setTurns(p=>[...p,{role:"nora",text:data.answerEn||"Interesting point. Can you explain more?"}]);
    } catch(e){ setError(e instanceof Error?e.message:String(e)); } finally { setBusy(false); }
  }
  return (
    <ProfileGate>
      <div className="space-y-6">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Mode</p><h1 className="mt-2 text-2xl font-extrabold">Debate Mode</h1><p className="mt-1 text-sm text-muted">Defend your opinion in English and get smart counterarguments from Nora.</p></div>
        <div className="flex flex-wrap gap-2">{TOPICS.map(t=>(<button key={t} className={`chip ${topic===t?"!border-brand !text-brand":""}`} onClick={()=>pick(t)}>{t.slice(0,42)}...</button>))}</div>
        <section className="card p-6">
          <div className="flex items-center gap-2 text-brand"><Swords size={18}/><h2 className="font-bold">Topic</h2></div>
          <p className="mt-3 rounded-2xl border border-border bg-surface2/60 p-4 text-sm">{topic}</p>
          <div className="mt-4 space-y-3 max-h-[45vh] overflow-y-auto">{turns.map((t,i)=>(<div key={i} className={`rounded-2xl border p-3 text-sm ${t.role==='you'?'ml-8 border-brand/25 bg-brand/10':'mr-8 border-cyanx/25 bg-cyanx/10'}`}><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">{t.role==='you'?'You':'Nora'}</p><p>{t.text}</p></div>))}{busy && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin"/> Nora is thinking...</p>}</div>
          {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          <form className="mt-4 flex gap-2" onSubmit={(e)=>{e.preventDefault(); void send();}}><input className="input" value={input} onChange={e=>setInput(e.target.value)} placeholder="Give your opinion..."/><button className="btn btn-primary !px-3" type="submit" disabled={busy||!input.trim()}><Send size={16}/></button></form>
        </section>
      </div>
    </ProfileGate>
  );
}
