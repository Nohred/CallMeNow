/**
 * Helpers for local wall-clock values ("HH:mm", weekday names, ISO dates).
 * No time zone logic lives here; see expand.ts for that.
 */

export const WEEKDAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
] as const;

export type Weekday = (typeof WEEKDAYS)[number];

export const MINUTES_PER_DAY = 1440;

/** "09:30" → 570. "24:00" → 1440. Assumes the string already passed schema validation. */
export function localTimeToMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number) as [number, number];
  return h * 60 + m;
}

/** 570 → "09:30". 1440 → "24:00". */
export function minutesToLocalTime(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** Luxon weekday (1 = Monday … 7 = Sunday) → weekday name. */
export function weekdayFromLuxon(luxonWeekday: number): Weekday {
  const day = WEEKDAYS[luxonWeekday - 1];
  if (!day) throw new RangeError(`Invalid Luxon weekday: ${luxonWeekday}`);
  return day;
}

export function nextWeekday(day: Weekday): Weekday {
  return WEEKDAYS[(WEEKDAYS.indexOf(day) + 1) % 7] as Weekday;
}

/** A same-day piece of a local block, in minutes since local midnight. */
export interface DayPiece {
  /** 0 = the block's own day, 1 = the following day. */
  dayOffset: 0 | 1;
  startMin: number;
  endMin: number;
}

/**
 * Splits a local block into same-day pieces. When `end <= start` the block crosses
 * midnight (e.g. sleep 23:00–07:00 → [23:00–24:00] + next day [00:00–07:00]).
 * `start === end` is rejected by the schemas before reaching this function.
 */
export function splitAcrossMidnight(start: string, end: string): DayPiece[] {
  const startMin = localTimeToMinutes(start);
  const endMin = localTimeToMinutes(end);
  if (endMin > startMin) return [{ dayOffset: 0, startMin, endMin }];
  const pieces: DayPiece[] = [{ dayOffset: 0, startMin, endMin: MINUTES_PER_DAY }];
  if (endMin > 0) pieces.push({ dayOffset: 1, startMin: 0, endMin });
  return pieces;
}

/** Returns the first pair of overlapping [start, end) ranges, or null. */
export function findOverlap<T extends { startMin: number; endMin: number }>(
  pieces: T[],
): [T, T] | null {
  const sorted = [...pieces].sort((a, b) => a.startMin - b.startMin);
  for (let i = 1; i < sorted.length; i++) {
    const prev = sorted[i - 1] as T;
    const cur = sorted[i] as T;
    if (cur.startMin < prev.endMin) return [prev, cur];
  }
  return null;
}
