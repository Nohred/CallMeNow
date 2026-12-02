"use client";

import { cn } from "cn";
import { DateTime } from "luxon";
import { useState } from "react";
import { answerRequest, withdrawRequest } from "@/app/_actions/requests";
import type { CallRequestView } from "@/app/_data/schedules";
import { MascotBadge } from "@/components/illustrations";
import type { MascotKind } from "@/lib/mascot";
import { inPlace } from "@/lib/place";
import { ConfirmDialog } from "./confirm-dialog";
import { FormMessage } from "./form";
import { buttonClass, surfaceClass } from "./styles";

type Person = { name: string; timeZone: string; mascot: MascotKind };

const STATUS: Record<CallRequestView["status"], { label: string; className: string }> = {
  pending: { label: "Waiting", className: "bg-secondary text-ink" },
  accepted: { label: "Booked", className: "bg-both-100 text-both-700" },
  declined: { label: "Declined", className: "bg-destructive/10 text-destructive" },
  cancelled: { label: "Withdrawn", className: "bg-secondary text-ink-muted" },
  expired: { label: "Expired", className: "bg-secondary text-ink-muted" },
};

function when(iso: string, zone: string, minutes: number, weekly: boolean) {
  const a = DateTime.fromISO(iso).setZone(zone);
  const b = a.plus({ minutes });
  return `${weekly ? `Every ${a.toFormat("cccc")} from ${a.toFormat("d LLL")}` : a.toFormat("ccc d LLL")}, ${a.toFormat("HH:mm")}–${b.toFormat("HH:mm")}`;
}

type Pending = { id: string; action: "accept" | "decline" | "withdraw"; summary: string };

/**
 * Call requests on Home (and Calls): ones my partner sent me, with Accept /
 * Decline, and mine with their status. Every answer previews first (dry run).
 */
export function RequestsPanel({ requests, me, partner }: { requests: CallRequestView[]; me: Person; partner: Person }) {
  const [confirm, setConfirm] = useState<Pending | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ status: "idle" | "success" | "error"; message?: string }>({ status: "idle" });

  const incoming = requests.filter((r) => r.direction === "incoming" && r.status === "pending");
  const others = requests.filter((r) => !(r.direction === "incoming" && r.status === "pending"));
  if (requests.length === 0 && result.status === "idle") return null;

  async function preview(id: string, action: Pending["action"]) {
    setBusy(true);
    setResult({ status: "idle" });
    const r = action === "withdraw" ? await withdrawRequest(id, true) : await answerRequest(id, action, true);
    setBusy(false);
    if (r.status === "error") setResult(r);
    else setConfirm({ id, action, summary: r.message ?? "" });
  }

  async function apply() {
    if (!confirm) return;
    setBusy(true);
    const r = confirm.action === "withdraw" ? await withdrawRequest(confirm.id, false) : await answerRequest(confirm.id, confirm.action, false);
    setBusy(false);
    setConfirm(null);
    setResult(r);
  }

  const row = (r: CallRequestView, actions: React.ReactNode) => {
    const asker = r.direction === "incoming" ? partner : me;
    const weekly = r.repeat === "weekly";
    return (
      <li key={r.id} className="py-3.5" data-testid="request">
        <div className="flex items-start gap-3">
          <MascotBadge kind={asker.mascot} size={34} />
          <div className="min-w-0 flex-1">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.9375rem]">
              <span className="font-semibold">{r.direction === "incoming" ? `${partner.name} asked for a call` : `You asked ${partner.name}`}</span>
              <span className={cn("rounded-full px-2 py-0.5 text-[0.75rem] font-semibold", STATUS[r.status].className)}>
                {STATUS[r.status].label}
              </span>
            </p>
            <p className="mt-1 font-semibold tabular-nums">
              {when(r.start, me.timeZone, r.durationMinutes, weekly)} <span className="font-normal text-ink-muted">your time</span>
            </p>
            <p className="text-sm text-ink-muted tabular-nums">
              {when(r.start, partner.timeZone, r.durationMinutes, weekly)} for {partner.name} {inPlace(partner.timeZone)}
            </p>
            {r.note && <p className="mt-2 rounded-control bg-both-50 px-3 py-2 text-[0.9375rem]">“{r.note}”</p>}
            {actions && <div className="mt-3 flex flex-wrap gap-2">{actions}</div>}
          </div>
        </div>
      </li>
    );
  };

  return (
    <section id="requests" aria-labelledby="requests-title" className={`${surfaceClass} -mx-2 scroll-mt-4 px-4 py-5 shadow-rest sm:mx-0 sm:p-7`}>
      <h2 id="requests-title" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
        Call requests
        {incoming.length > 0 && (
          <span className="ml-2 inline-grid min-w-6 place-items-center rounded-full bg-primary px-1.5 align-middle text-[0.75rem] text-primary-foreground">
            {incoming.length}
          </span>
        )}
      </h2>
      <p className="mt-0.5 text-sm text-ink-muted">
        Ask for a call from any hour on the heatmap. Accepting a request books it for both of you.
      </p>
      <FormMessage status={result.status} message={result.message} />
      {requests.length > 0 && (
        <ul className="mt-2 divide-y divide-rule" aria-label="Call requests">
          {incoming.map((r) =>
            row(
              r,
              <>
                <button type="button" className={buttonClass("primary", "h-11 px-4 text-sm")} disabled={busy} onClick={() => preview(r.id!, "accept")}>
                  Accept
                </button>
                <button type="button" className={buttonClass("secondary", "h-11 px-4 text-sm")} disabled={busy} onClick={() => preview(r.id!, "decline")}>
                  Decline
                </button>
              </>,
            ),
          )}
          {others.map((r) =>
            row(
              r,
              r.direction === "outgoing" && r.status === "pending" ? (
                <button type="button" className={buttonClass("quiet", "h-11 px-3 text-sm")} disabled={busy} onClick={() => preview(r.id!, "withdraw")}>
                  Withdraw
                </button>
              ) : null,
            ),
          )}
        </ul>
      )}

      <ConfirmDialog
        open={confirm !== null}
        title={confirm?.action === "accept" ? "Book this call?" : confirm?.action === "decline" ? "Decline this request?" : "Withdraw your request?"}
        confirmLabel={confirm?.action === "accept" ? "Accept and book" : confirm?.action === "decline" ? "Decline" : "Withdraw"}
        pendingLabel="Saving…"
        cancelLabel="Not now"
        tone={confirm?.action === "accept" ? "primary" : "danger"}
        pending={busy}
        onConfirm={apply}
        onClose={() => setConfirm(null)}
      >
        <p data-testid="request-preview">{confirm?.summary}</p>
      </ConfirmDialog>
    </section>
  );
}
