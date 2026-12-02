import { DateTime } from "luxon";
import { weeklyRulePieces, type AvailabilityStatus, type LocalDate, type WeeklyRule } from "../schemas";
import { MINUTES_PER_DAY, WEEKDAYS, minutesToLocalTime, type Weekday } from "../time/local";
import type { DayBlock, StoredRule } from "./store";

/*
 * Conversions between the 1-hour painting grid and minute-based blocks, plus
 * the normalisation every write uses: same-day pieces, sorted, touching pieces
 * with the same status merged, and (optionally) gaps filled as "free".
 */

export type DayHours = AvailabilityStatus[];
export type WeekGrid = Record<Weekday, DayHours>;

export const HOURS = 24;

export function emptyDay(status: AvailabilityStatus = "free"): DayHours {
  return Array.from({ length: HOURS }, () => status);
}

export function emptyWeek(): WeekGrid {
  return Object.fromEntries(WEEKDAYS.map((d) => [d, emptyDay()])) as WeekGrid;
}

/** Hours of one day → runs of equal status (the whole day is covered). */
export function hoursToBlocks(hours: DayHours): DayBlock[] {
  const blocks: DayBlock[] = [];
  hours.forEach((status, h) => {
    const last = blocks.at(-1);
    if (last && last.status === status && last.endMin === h * 60) last.endMin = (h + 1) * 60;
    else blocks.push({ startMin: h * 60, endMin: (h + 1) * 60, status });
  });
  return blocks;
}

/**
 * Blocks of one day → hours. Each hour takes the status that covers most of
 * it; uncovered time counts as free (the grid's rule: unpainted = free).
 */
export function blocksToHours(blocks: DayBlock[]): DayHours {
  return Array.from({ length: HOURS }, (_, h) => {
    const from = h * 60;
    const to = from + 60;
    const minutes: Record<AvailabilityStatus, number> = { free: 0, busy: 0, sleep: 0 };
    for (const b of blocks) minutes[b.status] += Math.max(0, Math.min(b.endMin, to) - Math.max(b.startMin, from));
    minutes.free += 60 - minutes.free - minutes.busy - minutes.sleep;
    if (minutes.busy > minutes.free && minutes.busy >= minutes.sleep) return "busy";
    if (minutes.sleep > minutes.free && minutes.sleep > minutes.busy) return "sleep";
    return "free";
  });
}

/** Sorts, merges touching pieces with the same status and optionally fills gaps with free. */
export function normalizeDay(blocks: DayBlock[], fillGapsAsFree: boolean): DayBlock[] {
  const sorted = blocks.filter((b) => b.endMin > b.startMin).sort((a, b) => a.startMin - b.startMin);
  const filled: DayBlock[] = [];
  let cursor = 0;
  for (const b of sorted) {
    if (fillGapsAsFree && b.startMin > cursor) filled.push({ startMin: cursor, endMin: b.startMin, status: "free" });
    filled.push({ ...b });
    cursor = Math.max(cursor, b.endMin);
  }
  if (fillGapsAsFree && cursor < MINUTES_PER_DAY) filled.push({ startMin: cursor, endMin: MINUTES_PER_DAY, status: "free" });
  const merged: DayBlock[] = [];
  for (const b of filled) {
    const last = merged.at(-1);
    if (last && last.status === b.status && last.endMin === b.startMin) last.endMin = b.endMin;
    else merged.push(b);
  }
  return merged;
}

/** Weekly rules (which may cross midnight) → normalised same-day pieces per weekday index. */
export function rulesToStored(rules: WeeklyRule[], fillGapsAsFree: boolean): StoredRule[] {
  const byDay = new Map<number, DayBlock[]>(WEEKDAYS.map((_, i) => [i, []]));
  for (const piece of weeklyRulePieces(rules)) {
    byDay.get(WEEKDAYS.indexOf(piece.weekday))!.push({ startMin: piece.startMin, endMin: piece.endMin, status: piece.status });
  }
  return [...byDay.entries()].flatMap(([weekday, blocks]) =>
    normalizeDay(blocks, fillGapsAsFree).map((b) => ({ ...b, weekday })),
  );
}

/** Stored pieces → weekly rules in the domain's vocabulary (one rule per piece). */
export function storedToRules(rules: StoredRule[]): WeeklyRule[] {
  return [...rules]
    .sort((a, b) => a.weekday - b.weekday || a.startMin - b.startMin)
    .map((r) => ({
      weekday: WEEKDAYS[r.weekday]!,
      start: minutesToLocalTime(r.startMin),
      end: minutesToLocalTime(r.endMin),
      status: r.status,
    }));
}

/** Stored pieces → the painting grid. */
export function storedToGrid(rules: StoredRule[]): WeekGrid {
  return Object.fromEntries(
    WEEKDAYS.map((day, i) => [day, blocksToHours(rules.filter((r) => r.weekday === i))]),
  ) as WeekGrid;
}

/** The painting grid → weekly rules covering the whole week (free included). */
export function gridToRules(grid: WeekGrid): WeeklyRule[] {
  return WEEKDAYS.flatMap((weekday) =>
    hoursToBlocks(grid[weekday]).map((b) => ({
      weekday,
      start: minutesToLocalTime(b.startMin),
      end: minutesToLocalTime(b.endMin),
      status: b.status,
    })),
  );
}

// ─── Human-readable descriptions ─────────────────────────────────────────────

const STATUS_WORD: Record<AvailabilityStatus, string> = { free: "free", busy: "busy", sleep: "asleep" };
const SHORT: Record<Weekday, string> = {
  monday: "Mon",
  tuesday: "Tue",
  wednesday: "Wed",
  thursday: "Thu",
  friday: "Fri",
  saturday: "Sat",
  sunday: "Sun",
};

/** "09:00–18:00 busy, 23:00–24:00 asleep", or "all free". Free blocks are implied. */
export function describeDay(blocks: DayBlock[]): string {
  const marked = normalizeDay(blocks, false).filter((b) => b.status !== "free");
  if (marked.length === 0) return "all free";
  return marked
    .map((b) => `${minutesToLocalTime(b.startMin)}–${minutesToLocalTime(b.endMin)} ${STATUS_WORD[b.status]}`)
    .join(", ");
}

/** Groups consecutive weekdays with identical days: "Mon–Fri 09:00–18:00 busy; Sat–Sun all free". */
export function describeWeek(rules: StoredRule[], onlyDays?: number[]): string {
  const days = (onlyDays ?? WEEKDAYS.map((_, i) => i)).slice().sort((a, b) => a - b);
  const groups: Array<{ from: number; to: number; text: string }> = [];
  for (const d of days) {
    const text = describeDay(rules.filter((r) => r.weekday === d));
    const last = groups.at(-1);
    if (last && last.text === text && last.to === d - 1) last.to = d;
    else groups.push({ from: d, to: d, text });
  }
  return groups
    .map((g) => {
      const from = SHORT[WEEKDAYS[g.from]!];
      const label = g.from === g.to ? from : `${from}${g.to === g.from + 1 ? ", " : "–"}${SHORT[WEEKDAYS[g.to]!]}`;
      return `${label} ${g.text}`;
    })
    .join("; ");
}

/** Weekday indexes whose blocks differ between two stored weeks. */
export function changedWeekdays(before: StoredRule[], after: StoredRule[]): number[] {
  const key = (rules: StoredRule[], d: number) =>
    JSON.stringify(normalizeDay(rules.filter((r) => r.weekday === d), true));
  return WEEKDAYS.map((_, i) => i).filter((d) => key(before, d) !== key(after, d));
}

/** "Fri 12 Feb 2027". */
export function formatDate(date: LocalDate): string {
  return DateTime.fromISO(date, { zone: "utc" }).toFormat("ccc d LLL yyyy");
}
