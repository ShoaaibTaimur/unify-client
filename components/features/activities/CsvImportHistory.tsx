"use client";

import { useState } from "react";
import { format } from "date-fns";
import { History, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  getServerErrorMessage,
  useCsvImportsQuery,
  useDeleteCsvImportMutation,
  useDeleteCsvImportsMutation,
} from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog";
import type { CsvImportRecord } from "@/types/api";

type DeleteTarget = { kind: "one"; record: CsvImportRecord } | { kind: "selected"; records: CsvImportRecord[] };

function importedAt(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : format(date, "MMM d, yyyy · h:mm a");
}

function plural(count: number, word: string) {
  if (count === 1) return `${count} ${word}`;
  return `${count} ${word.endsWith("y") ? `${word.slice(0, -1)}ies` : `${word}s`}`;
}

export function CsvImportHistory({ showOwner = false }: { showOwner?: boolean }) {
  const imports = useCsvImportsQuery();
  const [deleteImport, deletingOne] = useDeleteCsvImportMutation();
  const [deleteImports, deletingMany] = useDeleteCsvImportsMutation();
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [target, setTarget] = useState<DeleteTarget | null>(null);

  const list = imports.data ?? [];
  const deletable = list.filter((record) => record.remaining > 0);
  const selected = deletable.filter((record) => selectedIds.has(record.id));
  const allSelected = deletable.length > 0 && selected.length === deletable.length;
  const someSelected = selected.length > 0 && !allSelected;
  const isDeleting = deletingOne.isLoading || deletingMany.isLoading;

  const toggle = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(deletable.map((record) => record.id)));
  };

  const reportResult = (deletedCount: number, remaining: number, label: string) => {
    if (remaining > 0) {
      toast.warning(`Deleted ${plural(deletedCount, "activity")}. ${remaining} outside your class were kept.`);
    } else {
      toast.success(`Deleted ${label} and ${plural(deletedCount, "activity")}`);
    }
  };

  const confirmDelete = async (pending: DeleteTarget) => {
    try {
      if (pending.kind === "one") {
        const result = await deleteImport(pending.record.id).unwrap();
        reportResult(result.deletedCount, result.remaining, `"${pending.record.fileName}"`);
        setSelectedIds((current) => {
          const next = new Set(current);
          next.delete(pending.record.id);
          return next;
        });
      } else {
        const result = await deleteImports(pending.records.map((record) => record.id)).unwrap();
        reportResult(result.deletedCount, result.remaining, plural(result.deletedImports, "import"));
        if (result.skipped.length) toast.error(`${plural(result.skipped.length, "import")} could not be deleted`);
        setSelectedIds(new Set());
      }
    } catch (error) {
      toast.error(getServerErrorMessage(error));
    }
  };

  const confirmText =
    target?.kind === "one"
      ? `"${target.record.fileName}" and the ${plural(target.record.remaining, "activity")} it created`
      : target
        ? `${plural(target.records.length, "import")} and the ${plural(
            target.records.reduce((sum, record) => sum + record.remaining, 0),
            "activity"
          )} they created`
        : undefined;

  return (
    <section className="space-y-2 border-t border-border pt-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h3 className="flex items-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.14em] text-foreground">
          <History className="h-3.5 w-3.5 text-primary" /> Import history
        </h3>
        {deletable.length > 0 && (
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <label className="flex cursor-pointer items-center gap-2 py-1 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
              <Checkbox
                checked={allSelected ? true : someSelected ? "indeterminate" : false}
                onCheckedChange={toggleAll}
                disabled={isDeleting}
              />
              Select all
            </label>
            <Button
              variant="destructive"
              size="sm"
              className="h-9 rounded-[4px] px-3 font-mono text-[11px] font-semibold uppercase tracking-[0.12em] sm:h-8"
              disabled={isDeleting || selected.length === 0}
              onClick={() => setTarget({ kind: "selected", records: selected })}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              <span className="sm:hidden">Delete ({selected.length})</span>
              <span className="hidden sm:inline">Delete selected ({selected.length})</span>
            </Button>
          </div>
        )}
      </div>

      {imports.isLoading ? (
        <p className="font-mono text-[11px] text-muted-foreground">Loading imports…</p>
      ) : list.length === 0 ? (
        <p className="font-mono text-[11px] text-muted-foreground">
          No CSV imports yet. Each import you make appears here and can be undone.
        </p>
      ) : (
        <ul className="max-h-[50vh] divide-y sm:max-h-60 divide-border overflow-y-auto border border-border">
          {list.map((record) => {
            const canDelete = record.remaining > 0;
            const isSelected = selectedIds.has(record.id);
            return (
              <li
                key={record.id}
                className={`flex items-start justify-between gap-2 p-3 text-xs sm:items-center sm:gap-3 ${isSelected ? "bg-primary/5" : ""}`}
              >
                <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3 sm:items-center">
                  <Checkbox
                    className="mt-0.5 sm:mt-0"
                    checked={isSelected}
                    onCheckedChange={() => toggle(record.id)}
                    disabled={!canDelete || isDeleting}
                    aria-label={`Select ${record.fileName}`}
                  />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-foreground">{record.fileName}</span>
                    <span className="block font-mono text-[11px] text-muted-foreground">
                      <span className="block sm:inline">{importedAt(record.createdAt)}</span>
                      {showOwner && record.createdByName ? (
                        <span className="block sm:inline"><span className="hidden sm:inline"> · </span>by {record.createdByName}</span>
                      ) : null}
                      <span className="hidden sm:inline"> · </span>
                      <span className="block sm:inline">{record.remaining === record.count
                        ? plural(record.count, "activity")
                        : `${record.remaining} of ${plural(record.count, "activity")} left`}</span>
                    </span>
                  </span>
                </label>
                <Button
                  variant="outline"
                  size="sm"
                  aria-label={`Delete ${record.fileName}`}
                  className="h-9 w-9 shrink-0 rounded-[4px] border-border px-0 font-mono sm:h-8 sm:w-auto sm:px-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-destructive hover:border-destructive/50 hover:bg-destructive/10 hover:text-destructive"
                  disabled={isDeleting || !canDelete}
                  onClick={() => setTarget({ kind: "one", record })}
                >
                  <Trash2 className="h-3.5 w-3.5 sm:mr-1.5" />
                  <span className="hidden sm:inline">Delete</span>
                </Button>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDeleteDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) setTarget(null);
        }}
        title={target?.kind === "selected" ? "Delete selected imports?" : "Delete this import?"}
        itemName={confirmText}
        isPending={isDeleting}
        onConfirm={() => {
          if (target) void confirmDelete(target);
        }}
      />
    </section>
  );
}
