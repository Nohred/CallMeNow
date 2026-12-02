import { DateTime } from "luxon";

/*
 * When clocks change. Used by the calendar export (VTIMEZONE) and by Home's
 * "next clock change" note. Offsets come from Luxon (the IANA database).
 */

/** Offset changes of `zone` between two instants, found by scanning days and bisecting to the minute. */
export function offsetTransitions(zone: string, from: number, to: number): Array<{ at: number; before: number; after: number }> {
  const offset = (ms: number) => DateTime.fromMillis(ms, { zone }).offset;
  const out: Array<{ at: number; before: number; after: number }> = [];
  const DAY = 86_400_000;
  for (let t = from; t < to; t += DAY) {
    const a = offset(t);
    const b = offset(t + DAY);
    if (a === b) continue;
    let lo = t;
    let hi = t + DAY;
    while (hi - lo > 60_000) {
      const mid = lo + Math.floor((hi - lo) / 2 / 60_000) * 60_000;
      if (offset(mid) === a) lo = mid;
      else hi = mid;
    }
    out.push({ at: hi, before: a, after: b });
  }
  return out;
}


export interface ClockChange {
  /** The zone whose clocks change. */
  zone: string;
  /** Instant of the change (UTC epoch ms). */
  at: number;
  /** Minutes the other zone is ahead of `zone`… before and after the change, seen from `from`'s point of view. */
  gapBefore: number;
  gapAfter: number;
}

/**
 * The next time either clock changes within `days`, and how the gap between
 * the two zones (minutes zoneB is ahead of zoneA) moves. Null when neither
 * zone changes clocks in that window (e.g. Mexico City and Tokyo).
 */
export function nextClockChange(zoneA: string, zoneB: string, from: number, days = 400): ClockChange | null {
  const to = from + days * 86_400_000;
  const changes = [zoneA, zoneB]
    .flatMap((zone) => offsetTransitions(zone, from, to).map((t) => ({ zone, at: t.at })))
    .sort((x, y) => x.at - y.at);
  const first = changes[0];
  if (!first) return null;
  const gap = (ms: number) => DateTime.fromMillis(ms, { zone: zoneB }).offset - DateTime.fromMillis(ms, { zone: zoneA }).offset;
  return { zone: first.zone, at: first.at, gapBefore: gap(first.at - 60_000), gapAfter: gap(first.at) };
}
