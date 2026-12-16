"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, AlertCircle, ArrowLeft, DollarSign, KeyRound, Shield, Users } from "lucide-react";

interface AdminData {
  stats: { conversations: number; vocabulary: number; usageRecords: number; users: number };
  cost: { voiceSessions: number; textRequests: number; audioMinutes: number; estimatedUsd: number };
  provider: {
    openaiConfigured: boolean;
    voiceMode: string;
    realtimeModel: string;
    liveModel: string;
    textModel: string;
    voice: string;
    limits: { voiceSessionsPerDay: number; textRequestsPerDay: number };
  };
  note?: string;
}

export default function AdminPage() {
  const [key, setKey] = useState("");
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load(adminKey: string) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/admin", { headers: { "x-admin-key": adminKey } });
      const result = (await response.json()) as AdminData & { error?: string };
      if (!response.ok) throw new Error(result.error ?? "Access denied");
      setData(result);
      sessionStorage.setItem("aiet:adminKey", adminKey);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const stored = sessionStorage.getItem("aiet:adminKey");
    if (stored) {
      setKey(stored);
      void load(stored);
    }
  }, []);

  return (
    <div className="min-h-screen px-4 py-10">
      <div className="mx-auto max-w-6xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[0.18em] text-brand">
              <Shield size={14} /> Protected area
            </p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight">Admin Dashboard</h1>
            <p className="mt-1 text-sm text-muted">Provider configuration, usage and cost monitoring.</p>
          </div>
          <Link href="/dashboard" className="btn btn-ghost"><ArrowLeft size={16} /> Back to app</Link>
        </div>

        {!data && (
          <section className="card mx-auto max-w-md p-6">
            <label className="label" htmlFor="adminKey">Admin setup key</label>
            <input id="adminKey" type="password" className="input" value={key} onChange={(event) => setKey(event.target.value)} placeholder="ADMIN_SETUP_KEY from .env.local" />
            <button className="btn btn-primary mt-4 w-full" onClick={() => load(key)} disabled={busy || !key}>
              {busy ? "Checking…" : "Unlock dashboard"}
            </button>
            {error && <p className="mt-3 flex items-center gap-2 text-sm text-accent"><AlertCircle size={15} /> {error}</p>}
          </section>
        )}

        {data && (
          <>
            {data.note && <p className="card p-4 text-sm text-warning">{data.note}</p>}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              <Card icon={Users} label="Learners" value={String(data.stats.users)} />
              <Card icon={Activity} label="Conversations" value={String(data.stats.conversations)} />
              <Card icon={KeyRound} label="Saved words" value={String(data.stats.vocabulary)} />
              <Card icon={DollarSign} label="Est. cost" value={`$${data.cost.estimatedUsd}`} />
            </div>

            <div className="grid gap-6 lg:grid-cols-2">
              <section className="card p-6">
                <h2 className="text-base font-bold">Provider configuration</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <Row label="OpenAI configured" value={data.provider.openaiConfigured ? "Yes" : "No"} />
                  <Row label="Voice mode" value={data.provider.voiceMode} />
                  <Row label="Realtime model" value={data.provider.realtimeModel} />
                  <Row label="Live model" value={data.provider.liveModel} />
                  <Row label="Text model" value={data.provider.textModel} />
                  <Row label="Default voice" value={data.provider.voice} />
                  <Row label="Voice sessions / day" value={String(data.provider.limits.voiceSessionsPerDay)} />
                  <Row label="Tutor requests / day" value={String(data.provider.limits.textRequestsPerDay)} />
                </dl>
              </section>

              <section className="card p-6">
                <h2 className="text-base font-bold">Usage & costs</h2>
                <dl className="mt-4 space-y-3 text-sm">
                  <Row label="Voice sessions" value={String(data.cost.voiceSessions)} />
                  <Row label="Text requests" value={String(data.cost.textRequests)} />
                  <Row label="Audio minutes" value={String(data.cost.audioMinutes)} />
                  <Row label="Usage records" value={String(data.stats.usageRecords)} />
                </dl>
                <p className="mt-5 text-xs text-muted">
                  Cost figures come from your own usage_records table. Check current OpenAI pricing before setting limits.
                </p>
              </section>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Card({ icon: Icon, label, value }: { icon: React.ComponentType<{ size?: number }>; label: string; value: string }) {
  return (
    <div className="card flex items-center gap-4 p-5">
      <div className="grid h-11 w-11 place-items-center rounded-xl bg-brand/10 text-brand"><Icon size={20} /></div>
      <div><p className="text-xl font-extrabold">{value}</p><p className="text-[11px] text-muted">{label}</p></div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-border pb-2">
      <dt className="text-muted">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
