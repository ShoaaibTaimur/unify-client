"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { API_URL } from "@/lib/auth-client";
import { useAuth } from "@/lib/state";

const PROFILES = [
  { id: "admin", label: "Admin" },
  { id: "cr", label: "CR" },
] as const;

export function DevQuickLogin() {
  const { refetch } = useAuth();
  const [pending, setPending] = useState<string | null>(null);

  async function signInAs(profile: (typeof PROFILES)[number]["id"]) {
    setPending(profile);
    try {
      const response = await fetch(`${API_URL}/api/auth/dev-login`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile }),
      });
      if (response.status === 404) {
        throw new Error("Quick login is off on the API server. Set DEV_QUICK_LOGIN=true and restart it.");
      }
      const body = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(body.error || "Dev login failed");
      await refetch();
      toast.success(`Signed in as ${body.user?.name ?? profile}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setPending(null);
    }
  }

  return (
    <div className="mt-6 rounded-[4px] border border-dashed border-primary/40 bg-primary/5 p-3">
      <p className="font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
        Dev quick login
      </p>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {PROFILES.map((profile) => (
          <Button
            key={profile.id}
            type="button"
            variant="outline"
            disabled={pending !== null}
            onClick={() => void signInAs(profile.id)}
            className="h-9 rounded-[4px] font-mono text-[11px] uppercase tracking-wider hover:border-primary/50 hover:bg-primary/10 hover:text-primary"
          >
            {pending === profile.id ? "Signing in..." : profile.label}
          </Button>
        ))}
      </div>
    </div>
  );
}
