"use client";

import { DateTime } from "luxon";
import { useEffect, useId, useRef, useState } from "react";
import { bookCall, moveCall, type CallInput } from "@/app/_actions/calls";
import { askForCall } from "@/app/_actions/requests";
import { localToInstant } from "@/domain/time/expand";
import { localTimeToMinutes } from "@/domain/time/local";
import { inPlace } from "@/lib/place";
import { Field, FormMessage } from "./form";
import { buttonClass, inputClass } from "./styles";

export type SheetMode =
  /** New call: book it right away, or (`ask`) send the partner a request first. */
  | { kind: "book"; ask?: boolean }
  | { kind: "move"; callId: string; durationMinutes: number; repeat: "none" | "weekly" };

const DURATIONS = [15, 30, 45, 60] as const;

/**
 * Book or move a call: start (on my clock), length, one-time or weekly. The
 * partner's local time is shown live. "Check" runs a dry run and shows the
 * summary (and a warning outside shared free time) before saving. A new call
 * can instead be sent to the partner as a request (they get an email and
 * accept or decline in the app), with an optional note.
 */
export function BookingSheet({
  open,
  start,
  mode,
  me,
  partner,
  onClose,
  onDone,
}: {
  open: boolean;
  /** Proposed start (epoch ms). */
  start: number | null;
  mode: SheetMode;
  me: { timeZone: string };
  partner: { name: string; timeZone: string };
  onClose: () => void;
  onDone: (summary: string) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [duration, setDuration] = useState(30);
  const [repeat, setRepeat] = useState<"none" | "weekly">("none");
  const [how, setHow] = useState<"book" | "ask">("book");
  const [note, setNote] = useState("");
  const [preview, setPreview] = useState<{ summary: string; warn: boolean } | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | undefined>();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      const local = DateTime.fromMillis(start ?? Date.now(), { zone: me.timeZone });
      setDate(local.toISODate()!);
      setTime(local.toFormat("HH:mm"));
      setDuration(mode.kind === "move" ? mode.durationMinutes : 30);
      setRepeat(mode.kind === "move" ? mode.repeat : "none");
      setHow(mode.kind === "book" && mode.ask ? "ask" : "book");
      setNote("");
      setPreview(null);
      setError(undefined);
      dialog.showModal();
    }
    if (!open && dialog.open) dialog.close();
  }, [open, start, mode, me.timeZone]);

  const valid = /^\d{4}-\d{2}-\d{2}$/.test(date) && /^\d{2}:\d{2}$/.test(time);
  const theirs = valid
    ? DateTime.fromMillis(localToInstant(date, localTimeToMinutes(time), me.timeZone), { zone: partner.timeZone })
    : null;
  const input: CallInput = { date, time, durationMinutes: duration, repeat };

  async function run(dryRun: boolean) {
    setPending(true);
    setError(undefined);
    const r =
      mode.kind === "move"
        ? await moveCall(mode.callId, input, dryRun)
        : how === "ask"
          ? await askForCall({ ...input, ...(note.trim() ? { note: note.trim() } : {}) }, dryRun)
          : await bookCall(input, dryRun);
    setPending(false);
    if (r.status === "error") return setError(r.message);
    if (dryRun) setPreview({ summary: r.message ?? "", warn: (r.data?.warnings.length ?? 0) > 0 });
    else onDone(r.message ?? "");
  }

  const changed = () => setPreview(null);
  const asking = mode.kind === "book" && how === "ask";
  const title = mode.kind === "move" ? "Move the call" : asking ? `Ask ${partner.name} for a call` : "Book a call";
  const saveLabel = mode.kind === "move" ? "Move call" : asking ? "Send request" : "Book call";

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      className="m-auto mb-0 w-full max-w-[30rem] rounded-t-surface bg-surface p-0 text-ink shadow-float backdrop:bg-ink/40 sm:mb-auto sm:rounded-surface"
    >
      <form
        className="space-y-4 p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6"
        onSubmit={(e) => {
          e.preventDefault();
          void run(preview === null);
        }}
      >
        <h2 id={titleId} className="text-[1.1875rem] font-bold tracking-[-0.01em]">
          {title}
        </h2>
        {mode.kind === "book" && (
          <fieldset>
            <legend className="sr-only">How</legend>
            <div className="grid grid-cols-2 gap-1 rounded-control bg-secondary p-1">
              {(
                [
                  ["book", "Book it now"],
                  ["ask", `Ask ${partner.name} first`],
                ] as const
              ).map(([value, label]) => (
                <label
                  key={value}
                  className="flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] px-2 text-center text-sm font-semibold text-ink-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-rest has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
                >
                  <input type="radio" name="how" className="sr-only" checked={how === value} onChange={() => (setHow(value), changed())} />
                  {label}
                </label>
              ))}
            </div>
            <p className="mt-1.5 text-sm text-ink-muted">
              {asking
                ? `${partner.name} gets an email and can accept or decline in the app. Accepting books the call.`
                : `Booked straight away. ${partner.name} sees it in the app.`}
            </p>
          </fieldset>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">
            {(props) => (
              <input {...props} type="date" required value={date} onChange={(e) => (setDate(e.target.value), changed())} className={inputClass} />
            )}
          </Field>
          <Field label="Start (your time)">
            {(props) => (
              <input
                {...props}
                type="time"
                step={900}
                required
                value={time}
                onChange={(e) => (setTime(e.target.value), changed())}
                className={inputClass}
              />
            )}
          </Field>
        </div>
        <p className="text-sm text-ink-muted" aria-live="polite" data-testid="partner-time">
          {theirs ? `That’s ${theirs.toFormat("ccc d LLL, HH:mm")} for ${partner.name} ${inPlace(partner.timeZone)}.` : " "}
        </p>

        <fieldset>
          <legend className="text-sm font-semibold">Length</legend>
          <div className="mt-1.5 grid grid-cols-4 gap-1 rounded-control bg-secondary p-1">
            {DURATIONS.map((d) => (
              <label
                key={d}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] text-sm font-semibold text-ink-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-rest has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input type="radio" name="duration" className="sr-only" checked={duration === d} onChange={() => (setDuration(d), changed())} />
                {d} min
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="text-sm font-semibold">Repeat</legend>
          <div className="mt-1.5 grid grid-cols-2 gap-1 rounded-control bg-secondary p-1">
            {(
              [
                ["none", "One time"],
                ["weekly", "Every week"],
              ] as const
            ).map(([value, label]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center justify-center rounded-[9px] text-sm font-semibold text-ink-muted has-checked:bg-surface has-checked:text-ink has-checked:shadow-rest has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
              >
                <input type="radio" name="repeat" className="sr-only" checked={repeat === value} onChange={() => (setRepeat(value), changed())} />
                {label}
              </label>
            ))}
          </div>
          {repeat === "weekly" && (
            <p className="mt-1.5 text-sm text-ink-muted">Weekly calls stay at the same time on your clock.</p>
          )}
        </fieldset>

        {asking && (
          <Field label="Message (optional)">
            {(props) => (
              <textarea
                {...props}
                rows={2}
                maxLength={200}
                value={note}
                onChange={(e) => (setNote(e.target.value), changed())}
                placeholder="Movie night?"
                className={`${inputClass} h-auto min-h-[4.5rem] resize-none py-2.5`}
              />
            )}
          </Field>
        )}

        {preview && (
          <div
            role="status"
            data-testid="call-preview"
            className={preview.warn ? "rounded-control bg-destructive/8 px-4 py-3 text-[0.9375rem] leading-relaxed" : "rounded-control bg-both-50 px-4 py-3 text-[0.9375rem] leading-relaxed"}
          >
            {preview.summary}
          </div>
        )}
        <FormMessage status={error ? "error" : "idle"} message={error} />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className={buttonClass("secondary")} onClick={onClose} disabled={pending}>
            Cancel
          </button>
          <button type="submit" className={buttonClass("primary")} disabled={pending || !valid}>
            {pending ? (preview ? (asking ? "Sending…" : "Saving…") : "Checking…") : preview ? saveLabel : "Check"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
