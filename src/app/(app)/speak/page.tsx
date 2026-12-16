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
          <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">AI Speaking</h1>
          <p className="mt-1 text-sm text-muted">
            Real-time voice conversation. Speak English or Arabic — Nora listens, replies, corrects, and teaches.
          </p>
        </div>
        <VoiceTeacher profile={profile} />
      </div>
    </ProfileGate>
  );
}
