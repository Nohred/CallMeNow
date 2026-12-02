"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import { createCalendarLink } from "@/app/_actions/calls";
import { ConfirmDialog } from "@/app/_components/confirm-dialog";
import { FormMessage } from "@/app/_components/form";
import { buttonClass, inputClass } from "@/app/_components/styles";

/**
 * The calendar subscription link: created on request, shown once (only its
 * hash is stored), and replaceable. Explains that subscribed calendars
 * refresh slowly, so the per-call download is the instant option.
 */
export function CalendarFeed({ createdAt }: { createdAt: string | null }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [token, setToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | undefined>();

  async function ask() {
    setPending(true);
    const r = await createCalendarLink(true);
    setPending(false);
    if (r.status === "error") setError(r.message);
    else setPreview(r.message ?? "");
  }

  async function create() {
    setPending(true);
    const r = await createCalendarLink(false);
    setPending(false);
    setPreview(null);
    if (r.status === "error" || !r.data?.token) return setError(r.message);
    setToken(r.data.token);
  }

  const https = token ? `${location.origin}/api/calendar/${token}.ics` : "";
  const webcal = https.replace(/^https?:/, "webcal:");

  return (
    <div className="space-y-4 text-[0.9375rem]">
      <p className="leading-relaxed text-ink-muted">
        Subscribe once and every call shows up in your phone’s calendar, with an alarm 15 minutes before. Subscribed
        calendars can take several hours to refresh, so for a call you just booked, “Add to calendar” on the Calls page
        is the instant option.
      </p>

      {token ? (
        <div className="space-y-3" data-testid="feed-link">
          <p className="font-semibold">Your new link (shown only this once):</p>
          <input readOnly value={https} aria-label="Calendar link" className={inputClass} onFocus={(e) => e.currentTarget.select()} />
          <div className="flex flex-wrap gap-2">
            <a href={webcal} className={buttonClass("primary")}>
              Open in my calendar app
            </a>
            <button
              type="button"
              className={buttonClass("secondary")}
              onClick={async () => {
                await navigator.clipboard.writeText(https);
                setCopied(true);
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
          <p className="text-sm text-ink-muted">
            iPhone: “Open in my calendar app” then Subscribe. Google Calendar: Other calendars → From URL, and paste the
            link. Anyone with this link can see your calls, so keep it to yourself.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {createdAt && (
            <p className="text-ink-muted">
              You created a link on {DateTime.fromISO(createdAt).toFormat("d LLLL yyyy")}. For safety it is not shown
              again; make a new one to add another device.
            </p>
          )}
          <button type="button" className={buttonClass(createdAt ? "secondary" : "primary", "w-full sm:w-auto")} disabled={pending} onClick={ask}>
            {createdAt ? "Make a new link" : "Create a subscription link"}
          </button>
        </div>
      )}
      <FormMessage status={error ? "error" : "idle"} message={error} />

      <ConfirmDialog
        open={preview !== null}
        title={createdAt ? "Make a new link?" : "Create a link?"}
        confirmLabel={createdAt ? "Make a new link" : "Create link"}
        pendingLabel="Creating…"
        cancelLabel="Not now"
        pending={pending}
        onConfirm={create}
        onClose={() => setPreview(null)}
      >
        <p>{preview}</p>
      </ConfirmDialog>
    </div>
  );
}
