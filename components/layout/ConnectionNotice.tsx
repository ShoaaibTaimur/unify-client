"use client";

import { useSyncExternalStore } from "react";
import { useSelector } from "react-redux";

type QueryEntry = { status?: string; data?: unknown };
type NoticeState = {
  serverApi?: { queries?: Record<string, QueryEntry | undefined> };
  authentication?: { status?: string };
};

function subscribeToNetwork(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

function selectShowingStaleData(state: NoticeState) {
  if (state.authentication?.status === "offline") return true;
  const queries = state.serverApi?.queries ?? {};
  return Object.values(queries).some(
    (query) => query?.status === "rejected" && query.data !== undefined
  );
}

export function ConnectionNotice() {
  const online = useSyncExternalStore(
    subscribeToNetwork,
    () => navigator.onLine,
    () => true
  );
  const showingStaleData = useSelector(selectShowingStaleData);

  if (online && !showingStaleData) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,env(safe-area-inset-bottom))] z-50 flex justify-center px-4"
    >
      <p className="max-w-full text-balance text-center rounded-[4px] border border-border bg-card px-3 py-2 font-mono text-[11px] uppercase tracking-wider text-muted-foreground shadow-2xs">
        {online ? "Reconnecting — showing last loaded data" : "You are offline — showing last loaded data"}
      </p>
    </div>
  );
}
