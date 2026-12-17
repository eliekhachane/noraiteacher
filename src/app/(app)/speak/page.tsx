"use client";

import { VoiceTeacher } from "@/components/VoiceTeacher";
import { ProfileGate } from "@/components/ProfileGate";
import { useStore } from "@/lib/store";

export default function SpeakPage() {
  const { profile } = useStore();
  return (
    <ProfileGate>
      <div className="space-y-5">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-brand">Priority 1 — Voice first</p>
          <h1 className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl">Nora Live</h1>
          <p className="mt-1 text-sm text-muted">
            Press the microphone and start speaking. Nora listens, replies naturally, corrects important mistakes, and remembers your progress.
          </p>
        </div>
        <VoiceTeacher profile={profile} />
      </div>
    </ProfileGate>
  );
}
