"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { Onboarding } from "./Onboarding";
import { useStore } from "@/lib/store";

export function ProfileGate({ children }: { children: React.ReactNode }) {
  const { profile } = useStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);

  // localStorage is not available during SSR - avoid an onboarding flash.
  if (!mounted) {
    return (
      <div className="grid min-h-[50vh] place-items-center">
        <Loader2 className="animate-spin text-brand" size={28} />
      </div>
    );
  }

  if (!profile.onboarded) return <Onboarding />;
  return <>{children}</>;
}
