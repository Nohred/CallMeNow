"use client";

import { cn } from "cn";
import { DateTime } from "luxon";
import { useMemo, useState } from "react";
import { clearException, saveException } from "@/app/_actions/availability";
import { ConfirmDialog } from "@/app/_components/confirm-dialog";
import { Field, FormMessage } from "@/app/_components/form";
import { buttonClass, inputClass, surfaceClass } from "@/app/_components/styles";
import { useUnsavedGuard } from "@/app/_components/use-unsaved-guard";
import { emptyDay, hoursToBlocks, type DayHours, type WeekGrid } from "@/domain/availability/grid";
import { minutesToLocalTime, weekdayFromLuxon } from "@/domain/time/local";
import { Painter, ToolPicker, type Tool } from "./painter";

export interface ExceptionDay {
  date: string;
  hours: DayHours;
  note: string | null;
  description: string;
}

const longDate = (date: string) => DateTime.fromISO(date).toFormat("cccc d LLLL");

/**
 * Date exceptions: pick a date, paint it differently from the typical week
 * (prefilled from it), preview and save. Upcoming exceptions are listed with
 * "Back to normal".
 */
export function Exceptions({
  template,
  exceptions,
  today,
  maxDate,
  place,
}: {
  template: WeekGrid;
  exceptions: ExceptionDay[];
  today: string;
  maxDate: string;
  place: string;
}) {
  const [date, setDate] = useState<string | null>(null);
  const [hours, setHours] = useState<DayHours>(emptyDay());
  const [initialHours, setInitialHours] = useState<DayHours>(emptyDay());
  const [note, setNote] = useState("");
  const [tool, setTool] = useState<Tool>("busy");
  const [dialog, setDialog] = useState<{ kind: "save" | "clear"; date: string; summary: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ status: "idle" | "success" | "error"; message?: string }>({ status: "idle" });

  const dirty = useMemo(() => date !== null && hours.some((s, h) => s !== initialHours[h]), [date, hours, initialHours]);
  useUnsavedGuard(dirty);

  function pick(next: string) {
    if (!next) return setDate(null);
    const existing = exceptions.find((e) => e.date === next);
    const base = existing ? existing.hours : template[weekdayFromLuxon(DateTime.fromISO(next).weekday)];
    setDate(next);
    setHours([...base]);
    setInitialHours([...base]);
    setNote(existing?.note ?? "");
    setResult({ status: "idle" });
  }

  const input = () => ({
    date: date!,
    blocks: hoursToBlocks(hours).map((b) => ({
      start: minutesToLocalTime(b.startMin),
      end: minutesToLocalTime(b.endMin),
      status: b.status,
    })),
    note: note.trim() || undefined,
  });

  async function preview() {
    setPending(true);
    const r = await saveException(input(), true);
    setPending(false);
    if (r.status === "error") setResult(r);
    else setDialog({ kind: "save", date: date!, summary: r.message ?? "" });
  }

  async function previewClear(day: string) {
    setPending(true);
    const r = await clearException(day, true);
    setPending(false);
    if (r.status === "error") setResult(r);
    else setDialog({ kind: "clear", date: day, summary: r.message ?? "" });
  }

  async function confirm() {
    if (!dialog) return;
    setPending(true);
    const r = dialog.kind === "save" ? await saveException(input(), false) : await clearException(dialog.date, false);
    setPending(false);
    setDialog(null);
    setResult(r);
    if (r.status === "success" && (dialog.kind === "save" || dialog.date === date)) setDate(null);
  }

  return (
    <section aria-labelledby="exceptions-title" className={cn(surfaceClass, "-mx-2 px-3 py-5 shadow-rest sm:mx-0 sm:p-7")}>
      <div className="px-1 sm:px-0">
        <h2 id="exceptions-title" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
          Exceptions
        </h2>
        <p className="mt-0.5 max-w-[60ch] text-sm text-ink-muted">
          Travelling, an exam, a party? Paint one date differently. That day ignores your typical week.
        </p>

        {exceptions.length > 0 && (
          <ul className="mt-4 divide-y divide-rule rounded-control ring-1 ring-rule" aria-label="Upcoming exceptions">
            {exceptions.map((e) => (
              <li key={e.date} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3.5 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">
                    {longDate(e.date)}
                    {e.note && <span className="font-normal text-ink-muted"> · {e.note}</span>}
                  </p>
                  <p className="text-sm text-ink-muted">{e.description}</p>
                </div>
                <div className="flex gap-1">
                  <button type="button" className={buttonClass("quiet", "h-11 px-3 text-sm")} onClick={() => pick(e.date)}>
                    Edit
                  </button>
                  <button
                    type="button"
                    className={buttonClass("quiet", "h-11 px-3 text-sm")}
                    disabled={pending}
                    onClick={() => previewClear(e.date)}
                  >
                    Back to normal
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <Field label="Date">
            {(props) => (
              <input
                {...props}
                type="date"
                min={today}
                max={maxDate}
                value={date ?? ""}
                onChange={(e) => pick(e.target.value)}
                className={inputClass}
              />
            )}
          </Field>
          {date && (
            <Field label="Note (optional)" hint="Shown to both of you, e.g. “Exam”.">
              {(props) => (
                <input {...props} value={note} maxLength={200} onChange={(e) => setNote(e.target.value)} className={inputClass} />
              )}
            </Field>
          )}
        </div>
        <FormMessage status={result.status} message={result.message} />
      </div>

      {date && (
        <div className="mt-4">
          <Painter
            label={`${longDate(date)}, on your clock ${place}`}
            columns={[{ key: date, label: DateTime.fromISO(date).toFormat("ccc d LLL"), name: longDate(date) }]}
            value={{ [date]: hours }}
            saved={{ [date]: initialHours }}
            tool={tool}
            onChange={(next) => setHours(next[date]!)}
          />
          <div className="sticky bottom-0 z-20 -mx-3 mt-2 border-t border-rule bg-surface/95 px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-7 sm:px-7">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <div className="sm:w-80">
                <ToolPicker tool={tool} onChange={setTool} name="exception-tool" />
              </div>
              <div className="flex flex-1 gap-2 sm:justify-end">
                <button type="button" className={buttonClass("secondary", "h-11 flex-1 sm:flex-none")} onClick={() => setDate(null)}>
                  Cancel
                </button>
                <button type="button" className={buttonClass("primary", "h-11 flex-1 sm:flex-none")} disabled={pending} onClick={preview}>
                  {pending && !dialog ? "Checking…" : "Save exception"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={dialog !== null}
        title={dialog?.kind === "clear" ? "Back to your typical week?" : "Save this exception?"}
        confirmLabel={dialog?.kind === "clear" ? "Back to normal" : "Save"}
        pendingLabel="Saving…"
        cancelLabel="Cancel"
        pending={pending}
        onConfirm={confirm}
        onClose={() => setDialog(null)}
      >
        <p data-testid="exception-preview">{dialog?.summary}</p>
      </ConfirmDialog>
    </section>
  );
}
