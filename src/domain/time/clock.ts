import { DateTime } from "luxon";
import { weekdayFromLuxon, type Weekday } from "./local";

/*
 * "What time is it there?" for the two-clock header. Offsets come from Luxon
 * for the given instant, so DST is always right; nothing is hard-coded.
 */

export interface ClockReading {
  timeZone: string;
  /** Local wall-clock time, "HH:mm". */
  time: string;
  weekday: Weekday;
  /** Local calendar date, "yyyy-MM-dd". */
  date: string;
}

export function readClock(instantMs: number, timeZone: string): ClockReading {
  const local = DateTime.fromMillis(instantMs, { zone: timeZone });
  return {
    timeZone,
    time: local.toFormat("HH:mm"),
    weekday: weekdayFromLuxon(local.weekday),
    date: local.toISODate()!,
  };
}

/** Minutes that `other` is ahead of `mine` at this instant (negative when behind). */
export function minutesAhead(instantMs: number, mine: string, other: string): number {
  const offset = (zone: string) => DateTime.fromMillis(instantMs, { zone }).offset;
  return offset(other) - offset(mine);
}

/** 420 → "7 hours ahead of you", -30 → "30 minutes behind you", 0 → "on your time". */
export function describeTimeDifference(minutes: number): string {
  if (minutes === 0) return "on the same time as you";
  const abs = Math.abs(minutes);
  const h = Math.floor(abs / 60);
  const m = abs % 60;
  const parts = [h && `${h} hour${h === 1 ? "" : "s"}`, m && `${m} minute${m === 1 ? "" : "s"}`].filter(Boolean);
  return `${parts.join(" ")} ${minutes > 0 ? "ahead of" : "behind"} you`;
}
