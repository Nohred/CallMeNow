"use client";

import { cn } from "cn";
import { useMemo, useState } from "react";
import { saveWeek } from "@/app/_actions/availability";
import { ConfirmDialog } from "@/app/_components/confirm-dialog";
import { FormMessage } from "@/app/_components/form";
import { buttonClass, surfaceClass } from "@/app/_components/styles";
import { useUnsavedGuard } from "@/app/_components/use-unsaved-guard";
import { emptyDay, gridToRules, type WeekGrid } from "@/domain/availability/grid";
import { WEEKDAYS, type Weekday } from "@/domain/time/local";
import { Painter, ToolPicker, type PainterColumn, type Tool } from "./painter";

const NAMES: Record<Weekday, string> = {
  monday: "Monday",
  tuesday: "Tuesday",
  wednesday: "Wednesday",
  thursday: "Thursday",
  friday: "Friday",
  saturday: "Saturday",
  sunday: "Sunday",
};
const COLUMNS: PainterColumn[] = WEEKDAYS.map((d) => ({ key: d, label: NAMES[d].slice(0, 3), name: NAMES[d] }));

function countChanges(a: WeekGrid, b: WeekGrid): number {
  return WEEKDAYS.reduce((sum, d) => sum + a[d].filter((s, h) => s !== b[d][h]).length, 0);
}

/**
 * "My week": paint the typical week, preview the change (dry run), then save.
 * Unpainted hours are free. Unsaved hours carry a dot, and leaving the page
 * with unsaved changes asks first.
 */
export function WeekEditor({ initial, hasTypicalWeek, place }: { initial: WeekGrid; hasTypicalWeek: boolean; place: string }) {
  const [grid, setGrid] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [everSaved, setEverSaved] = useState(hasTypicalWeek);
  const [tool, setTool] = useState<Tool>("busy");
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ status: "idle" | "success" | "error"; message?: string }>({ status: "idle" });

  const changes = useMemo(() => countChanges(grid, saved), [grid, saved]);
  const dirty = changes > 0;
  useUnsavedGuard(dirty);

  const update = (next: WeekGrid) => {
    setGrid(next);
    setResult({ status: "idle" });
  };

  async function openPreview() {
    setPending(true);
    const r = await saveWeek(gridToRules(grid), true);
    setPending(false);
    if (r.status === "error") setResult(r);
    else setPreview(r.message ?? "");
  }

  async function confirmSave() {
    setPending(true);
    const r = await saveWeek(gridToRules(grid), false);
    setPending(false);
    setPreview(null);
    setResult(r);
    if (r.status === "success") {
      setSaved(grid);
      setEverSaved(true);
    }
  }

  return (
    <section aria-labelledby="week-title" className={cn(surfaceClass, "relative -mx-2 px-3 pt-5 shadow-float sm:mx-0 sm:px-7 sm:pt-7")}>
      <div className="px-1 sm:px-0">
        <h2 id="week-title" className="text-[1.1875rem] font-bold tracking-[-0.01em] sm:text-[1.375rem]">
          Your typical week
          <span className="ml-2 align-middle text-[0.75rem] font-semibold tracking-wide text-ink-muted uppercase">repeats every week</span>
        </h2>
        <p className="mt-0.5 max-w-[60ch] text-sm text-ink-muted">
          On your clock, {place}. Tap or drag across hours to paint them; everything you leave white counts as free. Scroll
          with the hour labels on the left.
        </p>
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            className={buttonClass("secondary", "h-11 px-4 text-sm")}
            onClick={() =>
              update({ ...grid, tuesday: [...grid.monday], wednesday: [...grid.monday], thursday: [...grid.monday], friday: [...grid.monday] })
            }
          >
            Copy Monday to weekdays
          </button>
          <label className="relative">
            <span className="sr-only">Clear a day</span>
            <select
              value=""
              onChange={(e) => {
                const day = e.target.value as Weekday;
                if (day) update({ ...grid, [day]: emptyDay() });
              }}
              className={buttonClass("secondary", "h-11 appearance-none px-4 text-sm")}
            >
              <option value="">Clear day…</option>
              {WEEKDAYS.map((d) => (
                <option key={d} value={d}>
                  Clear {NAMES[d]}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <div className="mt-4">
        <Painter
          label={`Your typical week, on your clock ${place}`}
          columns={COLUMNS}
          value={grid}
          saved={saved}
          tool={tool}
          onChange={(next) => update(next as WeekGrid)}
        />
      </div>

      <div className="sticky bottom-0 z-20 -mx-3 mt-2 rounded-b-surface border-t border-rule bg-surface/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-7 sm:px-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="sm:w-80">
            <ToolPicker tool={tool} onChange={setTool} name="week-tool" />
          </div>
          <div className="flex flex-1 items-center gap-2 sm:justify-end">
            <p className="flex-1 text-sm text-ink-muted sm:flex-none" aria-live="polite" data-testid="unsaved">
              {dirty ? `${changes} unsaved ${changes === 1 ? "hour" : "hours"}` : everSaved ? "All saved" : "Not saved yet"}
            </p>
            {dirty && (
              <button type="button" className={buttonClass("quiet", "h-11 px-3 text-sm")} onClick={() => update(saved)}>
                Undo
              </button>
            )}
            <button
              type="button"
              className={buttonClass("primary", "h-11")}
              disabled={pending || (!dirty && everSaved)}
              onClick={openPreview}
            >
              {pending && !preview ? "Checking…" : "Save week"}
            </button>
          </div>
        </div>
        <FormMessage status={result.status} message={result.message} />
      </div>

      <ConfirmDialog
        open={preview !== null}
        title="Save your typical week?"
        confirmLabel="Save"
        pendingLabel="Saving…"
        pending={pending}
        onConfirm={confirmSave}
        onClose={() => setPreview(null)}
      >
        <p data-testid="week-preview">{preview}</p>
      </ConfirmDialog>
    </section>
  );
}
