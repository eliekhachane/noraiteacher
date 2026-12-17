"use client";
import { useState } from "react";
import { Camera, Loader2, Sparkles } from "lucide-react";
import { ProfileGate } from "@/components/ProfileGate";
import { askTutor } from "@/lib/tutor-client";
import { useStore } from "@/lib/store";

const SCENES = [
  { id:"office", title:"Office meeting", prompt:"A team meeting in a modern office. People are discussing ideas around a laptop.", emoji:"💼" },
  { id:"cafe", title:"Coffee shop", prompt:"A busy coffee shop where a barista is serving customers and people are working on laptops.", emoji:"☕" },
  { id:"airport", title:"Airport", prompt:"Travelers with luggage waiting at an airport gate, looking at departure screens.", emoji:"✈️" },
  { id:"park", title:"City park", prompt:"A sunny park with families, joggers, and friends having a picnic.", emoji:"🌳" },
];

export default function PhotoModePage() {
  const { profile } = useStore();
  const [scene, setScene] = useState(SCENES[0]);
  const [text, setText] = useState("");
  const [feedback, setFeedback] = useState<Record<string, unknown> | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function review() {
    if (!text.trim()) return; setBusy(true); setError(null);
    try {
      const result = await askTutor("correct", profile, `Photo mode: describe this scene in English. Scene: ${scene.prompt}\nLearner description: ${text}`);
      setFeedback(result);
    } catch(e){ setError(e instanceof Error?e.message:String(e)); } finally { setBusy(false); }
  }
  return (
    <ProfileGate>
      <div className="space-y-6">
        <div><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Mode</p><h1 className="mt-2 text-2xl font-extrabold">Photo Mode</h1><p className="mt-1 text-sm text-muted">Describe a scene in English and get feedback on your language.</p></div>
        <div className="flex flex-wrap gap-2">{SCENES.map(s=>(<button key={s.id} className={`chip ${scene.id===s.id?"!border-brand !text-brand":""}`} onClick={()=>{setScene(s); setFeedback(null);}}>{s.emoji} {s.title}</button>))}</div>
        <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
          <section className="card p-6">
            <div className="flex items-center gap-2 text-brand"><Camera size={18}/><h2 className="font-bold">Scene: {scene.title}</h2></div>
            <div className="mt-4 grid place-items-center rounded-2xl border border-border bg-gradient-to-br from-brand/10 to-cyanx/10 py-16 text-6xl">{scene.emoji}</div>
            <p className="mt-4 text-sm text-muted">{scene.prompt}</p>
            <label className="label mt-5" htmlFor="desc">Describe what you see</label>
            <textarea id="desc" className="input min-h-[140px]" value={text} onChange={e=>setText(e.target.value)} placeholder="Describe this scene in English..." />
            <button className="btn btn-primary mt-4" onClick={review} disabled={busy||!text.trim()}>{busy ? <Loader2 size={16} className="animate-spin"/> : <Sparkles size={16}/>} Get feedback</button>
            {error && <p className="mt-3 text-sm text-accent">{error}</p>}
          </section>
          <section className="card p-6">
            <h2 className="font-bold">Feedback</h2>
            {!feedback ? <p className="mt-8 text-center text-sm text-muted">Write a description and Nora will improve it.</p> : (
              <div className="mt-4 space-y-4 text-sm">
                <div><p className="label">Improved version</p><p className="rounded-xl bg-success/10 p-3 text-success">{String(feedback.improved ?? "")}</p></div>
                <div><p className="label">Natural alternative</p><p className="rounded-xl bg-brand/10 p-3">{String(feedback.naturalAlternative ?? "")}</p></div>
                {Array.isArray(feedback.corrections) && (feedback.corrections as Array<Record<string,string>>).map((c,i)=>(<div key={i} className="rounded-xl border border-border p-3"><p className="text-muted line-through">{c.original}</p><p className="font-medium text-success">→ {c.corrected}</p><p className="mt-1 text-xs text-muted">{c.explanationEn}</p></div>))}
              </div>
            )}
          </section>
        </div>
      </div>
    </ProfileGate>
  );
}
