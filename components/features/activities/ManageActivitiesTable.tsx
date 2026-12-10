"use client";

import { useState } from "react";
import { toast } from "sonner";
import { ACTIVITY_TYPES, type Activity } from "@/types/activity";
import { getServerErrorMessage, useDeleteActivitiesMutation } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { formatAppDate, formatAppTime } from "@/lib/date-utils";
import { ConfirmDeleteDialog } from "@/components/common/ConfirmDeleteDialog";
import { SelectionBar } from "@/components/common/SelectionBar";

function whenLabel(a: Activity) {
  if (a.startDate) return `${formatAppDate(a.startDate, "PPP")} – ${formatAppDate(a.endDate, "PPP")}`;
  const time = formatAppTime(a.time, a.date);
  return `${formatAppDate(a.date, "PPP")}${time ? `, ${time}` : ""}`;
}

function ScopeBadge({ activity }: { activity: Activity }) {
  if (!activity.batchId || activity.batchId === "all") {
    return (
      <span className="inline-flex items-center rounded-[4px] bg-primary/10 px-2 py-0.5 font-mono text-[10px] font-semibold text-primary border border-primary/20">
        Dept-wide
      </span>
    );
  }
  if (!activity.sectionId || activity.sectionId === "all") {
    return (
      <span className="inline-flex items-center rounded-[4px] bg-secondary px-2 py-0.5 font-mono text-[10px] font-semibold text-foreground border border-border">
        Batch-wide
      </span>
    );
  }
  return null;
}

export function ManageActivitiesTable({
  activities,
  onEdit,
  onDelete,
}: {
  activities: Activity[];
  onEdit: (a: Activity) => void;
  onDelete: (a: Activity) => void;
}) {
  const [deletingActivity, setDeletingActivity] = useState<Activity | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const [deleteActivities, bulkDeleting] = useDeleteActivitiesMutation();

  const selected = activities.filter((activity) => selectedIds.has(activity.id));
  const allSelected = activities.length > 0 && selected.length === activities.length;
  const someSelected = selected.length > 0 && !allSelected;

  const toggle = (id: string) => {
    setSelectedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelectedIds(allSelected ? new Set() : new Set(activities.map((activity) => activity.id)));
  };

  const deleteSelected = async () => {
    const ids = selected.map((activity) => activity.id);
    if (!ids.length) return;
    try {
      const result = await deleteActivities(ids).unwrap();
      const kept = result.forbiddenCount + result.notFoundCount;
      if (kept > 0) {
        toast.warning(`Deleted ${result.deletedCount} of ${ids.length} activities. ${kept} could not be deleted.`);
      } else {
        toast.success(`Deleted ${result.deletedCount} ${result.deletedCount === 1 ? "activity" : "activities"}`);
      }
      setSelectedIds(new Set());
    } catch (error) {
      toast.error(getServerErrorMessage(error));
    }
  };

  const actionButtonClass = "h-9 rounded-[4px] font-mono text-[11px] uppercase tracking-wider";

  return (
    <>
      <SelectionBar
        count={selected.length}
        singular="activity"
        plural="activities"
        onClear={() => setSelectedIds(new Set())}
        onDelete={() => setConfirmBulk(true)}
        isDeleting={bulkDeleting.isLoading}
      />

      <div className={`overflow-hidden rounded-[4px] border border-border bg-card shadow-2xs transition-[margin] duration-300 lg:hidden ${selected.length > 0 ? "mb-28 sm:mb-20" : ""}`}>
        {activities.length === 0 ? (
          <p className="px-4 py-10 text-center font-mono text-xs text-muted-foreground">No activities found.</p>
        ) : (
          <>
            <label className="flex cursor-pointer items-center gap-3 border-b border-border bg-secondary/40 px-3 py-2.5 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <Checkbox
                aria-label="Select all activities"
                checked={allSelected ? true : someSelected ? "indeterminate" : false}
                onCheckedChange={toggleAll}
                disabled={bulkDeleting.isLoading}
              />
              Select all ({activities.length})
            </label>
            <ul className="grid gap-px bg-border/60 sm:grid-cols-2 sm:[&>li:last-child:nth-child(odd)]:col-span-2">
              {activities.map((a) => (
                <li
                  key={a.id}
                  className={`flex gap-3 bg-card px-3 py-3 transition-shadow sm:px-4 ${selectedIds.has(a.id) ? "ring-1 ring-inset ring-primary/50" : ""}`}
                >
                  <Checkbox
                    className="mt-0.5"
                    aria-label={`Select ${a.subject} ${a.title}`}
                    checked={selectedIds.has(a.id)}
                    onCheckedChange={() => toggle(a.id)}
                    disabled={bulkDeleting.isLoading}
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <span className="break-words font-bold text-foreground">{a.subject}</span>
                      <ScopeBadge activity={a} />
                    </div>
                    <p className="font-mono text-xs">
                      <span className="font-bold text-primary">{a.title}</span>
                      <span className="text-muted-foreground"> · {ACTIVITY_TYPES[a.activityType].label}</span>
                    </p>
                    <p className="font-mono text-[11px] text-foreground/90">{whenLabel(a)}</p>
                    <div className="flex gap-2 pt-1">
                      <Button size="sm" variant="outline" className={`${actionButtonClass} flex-1 border-border hover:bg-primary/10 hover:text-primary`} onClick={() => onEdit(a)}>
                        Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className={`${actionButtonClass} flex-1 border-border text-destructive hover:bg-destructive/10 hover:text-destructive`}
                        onClick={() => setDeletingActivity(a)}
                      >
                        Delete
                      </Button>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <div className="hidden overflow-hidden rounded-[4px] border border-border bg-card shadow-2xs lg:block">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border bg-secondary/40 text-[10px] font-mono font-bold uppercase tracking-[0.14em] text-muted-foreground">
              <tr>
                <th className="w-10 py-3 pl-4 pr-0 text-left">
                  <Checkbox
                    className="align-middle"
                    aria-label="Select all activities"
                    checked={allSelected ? true : someSelected ? "indeterminate" : false}
                    onCheckedChange={toggleAll}
                    disabled={activities.length === 0 || bulkDeleting.isLoading}
                  />
                </th>
                <th className="px-4 py-3 text-left">Subject Name</th>
                <th className="px-4 py-3 text-left">Type</th>
                <th className="px-4 py-3 text-left">Course Code</th>
                <th className="px-4 py-3 text-left">When</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {activities.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center font-mono text-xs text-muted-foreground">
                    No activities found.
                  </td>
                </tr>
              )}
              {activities.map((a) => (
                <tr
                  key={a.id}
                  className={`border-b border-border/60 last:border-b-0 hover:bg-secondary/20 transition-colors ${selectedIds.has(a.id) ? "bg-primary/5" : ""}`}
                >
                  <td className="w-10 py-3 pl-4 pr-0">
                    <Checkbox
                      className="align-middle"
                      aria-label={`Select ${a.subject} ${a.title}`}
                      checked={selectedIds.has(a.id)}
                      onCheckedChange={() => toggle(a.id)}
                      disabled={bulkDeleting.isLoading}
                    />
                  </td>
                  <td className="px-4 py-3 font-medium">
                    <div className="font-bold text-foreground flex flex-wrap items-center gap-2">
                      <span>{a.subject}</span>
                      <ScopeBadge activity={a} />
                    </div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-muted-foreground">{ACTIVITY_TYPES[a.activityType].label}</td>
                  <td className="px-4 py-3 font-mono text-xs font-bold text-primary">{a.title}</td>
                  <td className="px-4 py-3 font-mono text-xs text-foreground/90 xl:whitespace-nowrap">{whenLabel(a)}</td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <Button size="sm" variant="ghost" className="rounded-[4px] font-mono text-[11px] uppercase tracking-wider hover:bg-primary/10 hover:text-primary mr-1" onClick={() => onEdit(a)}>
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="rounded-[4px] font-mono text-[11px] uppercase tracking-wider text-destructive hover:bg-destructive/10"
                      onClick={() => setDeletingActivity(a)}
                    >
                      Delete
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDeleteDialog
        open={!!deletingActivity}
        onOpenChange={(open) => {
          if (!open) setDeletingActivity(null);
        }}
        itemName={deletingActivity ? `activity "${deletingActivity.title}"` : "this activity"}
        onConfirm={() => {
          if (deletingActivity) {
            onDelete(deletingActivity);
            setDeletingActivity(null);
          }
        }}
      />

      <ConfirmDeleteDialog
        open={confirmBulk}
        onOpenChange={setConfirmBulk}
        title="Delete selected activities?"
        itemName={`${selected.length} selected ${selected.length === 1 ? "activity" : "activities"}`}
        isPending={bulkDeleting.isLoading}
        onConfirm={() => void deleteSelected()}
      />
    </>
  );
}
