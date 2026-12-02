"use client";

import { DateTime } from "luxon";
import { useEffect, useState } from "react";
import { placeFor } from "@/lib/place";

/*
 * Four small facts under the hero: the next call (counting down), shared free
 * time this week, calls this week, and the next clock change. Times that
 * depend on "now" render after mount.
 */

export interface ClockChangeView {
  zone: string;
  at: number;
  gapBefore: number;
  gapAfter: number;
}

function countdown(ms: number): string {
  const minutes = Math.max(0, Math.round(ms / 60_000));
  if (minutes < 1) return "now";
  if (minutes < 60) return `in ${minutes} min`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `in ${hours} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
  const days = Math.floor(hours / 24);
  return `in ${days} ${days === 1 ? "day" : "days"}${hours % 24 ? `, ${hours % 24} h` : ""}`;
}

const hoursText = (minutes: number) =>
  minutes % 60 === 0 ? `${minutes / 60} h` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;

export function StatsStrip({
  nextCall,
  sharedMinutes,
  callsThisWeek,
  clockChange,
  myZone,
  partnerName,
}: {
  nextCall: { start: number; end: number } | null;
  /** Minutes you're both free (in stretches of 30 min or more) over the next 7 days. */
  sharedMinutes: number;
  callsThisWeek: number;
  clockChange: ClockChangeView | null;
  myZone: string;
  partnerName: string;
}) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, []);

  const tiles = [
    {
      label: "Next call",
      value: nextCall ? (now === null ? " " : now >= nextCall.start && now < nextCall.end ? "Happening now" : countdown(nextCall.start - now)) : "None booked",
      detail: nextCall
        ? DateTime.fromMillis(nextCall.start, { zone: myZone }).toFormat("ccc d LLL, HH:mm") + " your time"
        : `Book one or ask ${partnerName}`,
    },
    {
      label: "Both free · next 7 days",
      value: sharedMinutes ? hoursText(sharedMinutes) : "No overlap",
      detail: "In stretches of 30 min or more",
    },
    {
      label: "Calls · next 7 days",
      value: String(callsThisWeek),
      detail: callsThisWeek === 1 ? "call booked" : "calls booked",
    },
    {
      label: "Next clock change",
      // The date on the clock that changes (Amsterdam's change can still be Saturday evening in Mexico).
      value: clockChange ? DateTime.fromMillis(clockChange.at, { zone: clockChange.zone }).toFormat("ccc d LLL") : "None soon",
      detail: clockChange
        ? `${placeFor(clockChange.zone)}: you’ll be ${Math.abs(clockChange.gapAfter) / 60} h apart (now ${Math.abs(clockChange.gapBefore) / 60} h)`
        : "Neither of you changes clocks this year",
    },
  ];

  return (
    <dl className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 sm:gap-4" aria-label="At a glance">
      {tiles.map((t) => (
        <div key={t.label} className="rounded-surface bg-surface px-3.5 py-3 shadow-rest sm:px-4">
          <dt className="text-[0.75rem] font-semibold tracking-wide text-ink-muted uppercase">{t.label}</dt>
          <dd className="mt-1 text-[1.125rem] leading-tight font-bold tabular-nums sm:text-[1.25rem]">{t.value}</dd>
          <dd className="mt-0.5 text-[0.8125rem] leading-snug text-ink-muted">{t.detail}</dd>
        </div>
      ))}
    </dl>
  );
}
