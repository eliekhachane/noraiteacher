"use client";
import { useState } from "react";
import { Loader2, Send, MessagesSquare } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const DIALOGUES = [
  { id:"coffee", title:"Ordering coffee", start:"Barista: Hi! What would you like today?" },
  { id:"directions", title:"Asking for directions", start:"Local: Excuse me, do you need help finding something?" },
  { id:"meeting", title:"Starting a meeting", start:"Colleague: Good morning! Ready to start the meeting?" },
  { id:"doctor", title:"At the doctor", start:"Doctor: Hello. What brings you in today?" },
];

export default function DialoguePage() {
  const { profile } = useStore();
  const [dlg, setDlg] = useState(DIALOGUES[0]);
  const [input, setInput] = useState("");
  const [turns, setTurns] = useState<Array<{role:"you"|"nora";text:string}>>([{role:"nora",text:DIALOGUES[0].start}]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  function pick(d: typeof DIALOGUES[0]){ setDlg(d); setTurns([{role:"nora",text:d.start}]); setInput(""); setError(null); }
  async function send() {
    const text=input.trim(); if(!text) return; setInput(""); const next=[...turns,{role:"you" as const,text}]; setTurns(next); setBusy(true); setError(null);
    try {
      const prompt=`Guided dialogue practice. Scenario: ${dlg.title}. Keep the dialogue realistic. Reply in 1-2 sentences and include a simple follow-up question. Learner level ${profile.level}. Conversation:\n${next.map(t=>`${t.role==='you'?'Learner':'Partner'}: ${t.text}`).join("\n")}\nPartner:`;
      const data = await askTutor("chat", profile, prompt) as {answerEn?:string};
      setTurns(p=>[...p,{role:"nora",text:data.answerEn||"Nice! What would you say next?"}]);
    } catch(e){ setError(e instanceof Error?e.message:String(e)); } finally { setBusy(false); }
  }
  return (
    <ProfileGate>
      <div className="space-y-6">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Mode</p><h1 className="mt-2 text-2xl font-extrabold">Dialogue Mode</h1><p className="mt-1 text-sm text-muted">Practice natural back-and-forth conversations step by step.</p></div>
        <div className="flex flex-wrap gap-2">{DIALOGUES.map(d=>(<button key={d.id} className={`chip ${dlg.id===d.id?"!border-brand !text-brand":""}`} onClick={()=>pick(d)}>{d.title}</button>))}</div>
        <section className="card p-6">
          <div className="flex items-center gap-2 text-brand"><MessagesSquare size={18}/><h2 className="font-bold">{dlg.title}</h2></div>
          <div className="mt-4 space-y-3 max-h-[45vh] overflow-y-auto">{turns.map((t,i)=>(<div key={i} className={`rounded-2xl border p-3 text-sm ${t.role==='you'?'ml-8 border-brand/25 bg-brand/10':'mr-8 border-cyanx/25 bg-cyanx/10'}`}><p className="mb-1 text-[10px] font-bold uppercase tracking-wider text-muted">{t.role==='you'?'You':'Partner'}</p><p>{t.text}</p></div>))}{busy && <p className="flex items-center gap-2 text-xs text-muted"><Loader2 size={13} className="animate-spin"/> Partner is replying...</p>}</div>
          {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          <form className="mt-4 flex gap-2" onSubmit={(e)=>{e.preventDefault(); void send();}}><input className="input" value={input} onChange={e=>setInput(e.target.value)} placeholder="Your reply..."/><button className="btn btn-primary !px-3" type="submit" disabled={busy||!input.trim()}><Send size={16}/></button></form>
        </section>
      </div>
    </ProfileGate>
  );
}
