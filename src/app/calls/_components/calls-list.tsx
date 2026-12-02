"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import { cancelCallAction } from "@/app/_actions/calls";
import { BookingSheet, type SheetMode } from "@/app/_components/booking-sheet";
import { ConfirmDialog } from "@/app/_components/confirm-dialog";
import { FormMessage } from "@/app/_components/form";
import { buttonClass, surfaceClass } from "@/app/_components/styles";
import { inPlace } from "@/lib/place";

export interface CallSeries {
  callId: string;
  start: string;
  end: string;
  durationMinutes: number;
  repeat: "none" | "weekly";
  bookedBy: "me" | "partner";
  /** Occurrences in the period loaded (weekly calls). */
  count: number;
}

const nextHour = () => Math.ceil(Date.now() / 3_600_000) * 3_600_000;

/** Upcoming calls with "Add to calendar", "Change" and "Cancel"; plus "Book a call". */
export function CallsList({
  calls,
  me,
  partner,
}: {
  calls: CallSeries[];
  me: { timeZone: string };
  partner: { name: string; timeZone: string };
}) {
  const [sheet, setSheet] = useState<{ start: number; mode: SheetMode } | null>(null);
  const [cancel, setCancel] = useState<{ id: string; summary: string } | null>(null);
  const [pending, setPending] = useState(false);
  const [result, setResult] = useState<{ status: "idle" | "success" | "error"; message?: string }>({ status: "idle" });

  async function previewCancel(id: string) {
    setPending(true);
    const r = await cancelCallAction(id, true);
    setPending(false);
    if (r.status === "error") setResult(r);
    else setCancel({ id, summary: r.message ?? "" });
  }

  async function confirmCancel() {
    if (!cancel) return;
    setPending(true);
    const r = await cancelCallAction(cancel.id, false);
    setPending(false);
    setCancel(null);
    setResult(r);
  }

  return (
    <>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button
            type="button"
            className={buttonClass("primary", "w-full sm:w-auto")}
            onClick={() => {
              setResult({ status: "idle" });
              setSheet({ start: nextHour(), mode: { kind: "book" } });
            }}
          >
            Book a call
          </button>
          <button
            type="button"
            className={buttonClass("secondary", "w-full sm:w-auto")}
            onClick={() => {
              setResult({ status: "idle" });
              setSheet({ start: nextHour(), mode: { kind: "book", ask: true } });
            }}
          >
            Ask {partner.name}
          </button>
        </div>
        <FormMessage status={result.status} message={result.message} />
      </div>

      {calls.length === 0 ? (
        <div className={`${surfaceClass} px-5 py-6 text-[0.9375rem] text-ink-muted shadow-rest`}>
          No calls booked yet. Book one here, or tap a teal hour on Home.
        </div>
      ) : (
        <ul className="space-y-3" aria-label="Upcoming calls">
          {calls.map((call) => {
            const start = Date.parse(call.start);
            const mine = DateTime.fromMillis(start, { zone: me.timeZone });
            const theirs = DateTime.fromMillis(start, { zone: partner.timeZone });
            return (
              <li key={call.callId} className={`${surfaceClass} p-4 shadow-rest sm:p-5`} data-testid="call">
                <p className="text-[0.8125rem] font-semibold tracking-wide text-booked uppercase">
                  {call.repeat === "weekly" ? `Every ${mine.toFormat("cccc")}` : "One time"} · {call.durationMinutes} min
                </p>
                <p className="mt-1 text-[1.0625rem] font-bold tabular-nums">
                  {call.repeat === "weekly" ? "Next: " : ""}
                  {mine.toFormat("cccc d LLLL, HH:mm")} <span className="font-normal text-ink-muted">your time</span>
                </p>
                <p className="text-[0.9375rem] text-ink-muted tabular-nums">
                  {theirs.toFormat("ccc d LLL, HH:mm")} for {partner.name} {inPlace(partner.timeZone)}
                  {call.bookedBy === "partner" ? ` · booked by ${partner.name}` : ""}
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a href={`/calls/${call.callId}/ics`} download className={buttonClass("secondary", "h-11 px-4 text-sm")}>
                    Add to calendar
                  </a>
                  <button
                    type="button"
                    className={buttonClass("quiet", "h-11 px-3 text-sm")}
                    onClick={() => {
                      setResult({ status: "idle" });
                      setSheet({
                        start,
                        mode: { kind: "move", callId: call.callId, durationMinutes: call.durationMinutes, repeat: call.repeat },
                      });
                    }}
                  >
                    Change
                  </button>
                  <button
                    type="button"
                    className={buttonClass("quiet", "h-11 px-3 text-sm text-destructive")}
                    disabled={pending}
                    onClick={() => previewCancel(call.callId)}
                  >
                    Cancel call
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <BookingSheet
        open={sheet !== null}
        start={sheet?.start ?? null}
        mode={sheet?.mode ?? { kind: "book" }}
        me={me}
        partner={partner}
        onClose={() => setSheet(null)}
        onDone={(summary) => {
          setSheet(null);
          setResult({ status: "success", message: summary });
        }}
      />
      <ConfirmDialog
        open={cancel !== null}
        title="Cancel this call?"
        confirmLabel="Cancel call"
        pendingLabel="Cancelling…"
        cancelLabel="Keep it"
        tone="danger"
        pending={pending}
        onConfirm={confirmCancel}
        onClose={() => setCancel(null)}
      >
        <p data-testid="cancel-preview">{cancel?.summary}</p>
      </ConfirmDialog>
    </>
  );
}
