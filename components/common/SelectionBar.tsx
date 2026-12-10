"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const EASE = "ease-[cubic-bezier(0.22,1,0.36,1)]";

export function SelectionBar({
  count,
  singular,
  plural,
  onClear,
  onDelete,
  isDeleting = false,
}: {
  count: number;
  singular: string;
  plural: string;
  onClear: () => void;
  onDelete: () => void;
  isDeleting?: boolean;
}) {
  const visible = count > 0;
  const [shownCount, setShownCount] = useState(count);
  if (visible && shownCount !== count) setShownCount(count);

  const content = (
    <>
      <p className="flex items-center gap-2 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-foreground">
        <span
          key={shownCount}
          className="inline-flex min-w-6 items-center justify-center rounded-[4px] bg-primary px-1.5 py-0.5 text-primary-foreground animate-in zoom-in-75 fade-in duration-200 motion-reduce:animate-none"
        >
          {shownCount}
        </span>
        {shownCount === 1 ? singular : plural} selected
      </p>
      <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
        <Button
          size="sm"
          variant="ghost"
          className="h-9 rounded-[4px] font-mono text-[11px] uppercase tracking-wider transition-colors lg:h-8"
          onClick={onClear}
          disabled={isDeleting || !visible}
          tabIndex={visible ? 0 : -1}
        >
          Clear selection
        </Button>
        <Button
          size="sm"
          variant="destructive"
          className="h-9 rounded-[4px] px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] transition-[background-color,scale] active:scale-[0.97] lg:h-8"
          onClick={onDelete}
          disabled={isDeleting || !visible}
          tabIndex={visible ? 0 : -1}
        >
          <Trash2 className={cn("mr-1.5 h-3.5 w-3.5", isDeleting && "animate-pulse")} />
          {isDeleting ? (
            "Deleting…"
          ) : (
            <>
              <span className="sm:hidden">Delete ({shownCount})</span>
              <span className="hidden sm:inline">Delete selected ({shownCount})</span>
            </>
          )}
        </Button>
      </div>
    </>
  );

  return (
    <>
      <div
        role="region"
        aria-label="Selection actions"
        aria-hidden={!visible}
        inert={!visible}
        className={cn(
          "fixed inset-x-3 bottom-[max(0.75rem,env(safe-area-inset-bottom))] z-40 flex flex-col gap-2 rounded-[4px] border border-border bg-card/95 px-3 py-2.5 shadow-lg backdrop-blur-md sm:inset-x-6 sm:flex-row sm:items-center sm:justify-between sm:px-4 lg:hidden",
          "transition-[translate,opacity] duration-300 will-change-[translate,opacity] motion-reduce:transition-none",
          EASE,
          visible
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-[calc(100%+1.5rem)] opacity-0"
        )}
      >
        {content}
      </div>

      <div
        aria-hidden={!visible}
        inert={!visible}
        className={cn(
          "hidden lg:grid transition-[grid-template-rows,opacity,margin] duration-300 motion-reduce:transition-none",
          EASE,
          visible ? "mb-2 grid-rows-[1fr] opacity-100" : "pointer-events-none mb-0 grid-rows-[0fr] opacity-0"
        )}
      >
        <div className="overflow-hidden">
          <div
            className={cn(
              "flex items-center justify-between gap-2 rounded-[4px] border border-border bg-secondary/40 px-4 py-2 transition-[translate] duration-300 motion-reduce:transition-none",
              EASE,
              visible ? "translate-y-0" : "-translate-y-2"
            )}
          >
            {content}
          </div>
        </div>
      </div>
    </>
  );
}
