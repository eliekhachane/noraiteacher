"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2 } from "lucide-react";
import { Onboarding } from "@/components/Onboarding";
import { useStore } from "@/lib/store";

export default function HomePage() {
  const router = useRouter();
  const { profile } = useStore();
  const [mounted, setMounted] = useState(false);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (mounted && profile.onboarded) router.replace("/dashboard");
  }, [mounted, profile.onboarded, router]);

  if (!mounted) {
    return (
      <div className="grid min-h-screen place-items-center">
        <Loader2 className="animate-spin text-brand" size={30} />
      </div>
    );
  }

  if (!profile.onboarded) return <Onboarding />;

  return (
    <div className="grid min-h-screen place-items-center">
      <Loader2 className="animate-spin text-brand" size={30} />
    </div>
  );
}
