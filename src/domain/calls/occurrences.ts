import { DateTime } from "luxon";
import { localToInstant } from "../time/expand";
import type { Interval } from "../time/intervals";

/*
 * When a call happens. A one-time call is a fixed UTC instant. A weekly call
 * repeats at the same local wall-clock time in its `timeZone` (the booker's),
 * computed week by week with localToInstant, so DST is applied by Luxon: a
 * time inside a spring-forward gap moves forward by the gap, and an ambiguous
 * fall-back time takes its first occurrence.
 */

export interface CallTiming {
  startsAt: string;
  durationMin: number;
  recurrence: "none" | "weekly";
  timeZone: string;
}

const WEEK = 7 * 24 * 3_600_000;

/** The call's anchor on its own clock: local date and minutes after midnight. */
export function localAnchor(call: Pick<CallTiming, "startsAt" | "timeZone">): { date: string; minutes: number } {
  const local = DateTime.fromISO(call.startsAt, { zone: "utc" }).setZone(call.timeZone);
  return { date: local.toISODate()!, minutes: local.hour * 60 + local.minute };
}

/** Occurrences (UTC epoch ms) that overlap `window`, sorted. */
export function callOccurrences(call: CallTiming, window: Interval): Interval[] {
  const first = Date.parse(call.startsAt);
  const length = call.durationMin * 60_000;
  if (call.recurrence === "none") {
    return first < window.end && first + length > window.start ? [{ start: first, end: first + length }] : [];
  }
  const { date, minutes } = localAnchor(call);
  const out: Interval[] = [];
  // Start a week early: the local time may sit an hour earlier in UTC than week 0 suggests.
  let week = Math.max(0, Math.floor((window.start - first) / WEEK) - 1);
  for (;; week++) {
    const day = DateTime.fromISO(date, { zone: "utc" }).plus({ weeks: week }).toISODate()!;
    const start = localToInstant(day, minutes, call.timeZone);
    if (start >= window.end) break;
    if (start + length > window.start) out.push({ start, end: start + length });
  }
  return out;
}

/** The next occurrence that has not ended at `now`, or null. */
export function nextOccurrence(call: CallTiming, now: number): Interval | null {
  return callOccurrences(call, { start: now, end: now + 2 * WEEK })[0] ?? null;
}
