import { DateTime } from "luxon";
import { localToInstant } from "@/domain/time/expand";
import { weekdayFromLuxon, type Weekday } from "@/domain/time/local";
import type { AvailabilityStatus, LocalDate } from "@/domain/schemas";

/*
 * Presentation model for the weekly heatmap. It decides nothing about who is
 * free: it takes what the domain layer already returns (each person's labeled
 * UTC intervals, booked calls as UTC intervals) and buckets it into the hours
 * of one local week on a chosen clock. Hour boundaries come from the domain's
 * localToInstant, so DST is handled the same way everywhere: a spring-forward
 * hour has zero length ("skipped"), a fall-back hour starts at its first
 * occurrence and lasts two hours ("repeated").
 */

export interface StatusInterval {
  /** UTC epoch ms, inclusive. */
  start: number;
  /** UTC epoch ms, exclusive. */
  end: number;
  status: AvailabilityStatus;
}

export interface TimeSpan {
  start: number;
  end: number;
}

export type PersonStatus = AvailabilityStatus | "unmarked";

export type CellState = "both" | "one" | "busy" | "asleep" | "booked" | "unmarked" | "skipped";

export interface HeatmapCell {
  /** 0 = first day of the week shown. */
  day: number;
  /** Local hour on the display clock, 0–23. */
  hour: number;
  start: number;
  end: number;
  state: CellState;
  /** Both free for only part of the hour. */
  partial: boolean;
  /** Part of a run of two or more whole hours where both are free. */
  best: boolean;
  /** The hour happens twice on the display clock (DST fall-back), so it spans two real hours. */
  repeated: boolean;
  viewer: PersonStatus;
  partner: PersonStatus;
}

export interface HeatmapDay {
  date: LocalDate;
  weekday: Weekday;
  cells: HeatmapCell[];
}

export interface HeatmapInput {
  /** First local day shown (usually a Monday), on the display clock. */
  weekStart: LocalDate;
  /** IANA zone of the clock the grid is drawn on. */
  zone: string;
  viewer: StatusInterval[];
  partner: StatusInterval[];
  calls?: TimeSpan[];
  days?: number;
}

const HOUR = 3_600_000;

function overlap(a: TimeSpan, b: TimeSpan): number {
  return Math.max(0, Math.min(a.end, b.end) - Math.max(a.start, b.start));
}

function coverage(intervals: StatusInterval[], span: TimeSpan, status: AvailabilityStatus): TimeSpan[] {
  return intervals
    .filter((i) => i.status === status && i.end > span.start && i.start < span.end)
    .map((i) => ({ start: Math.max(i.start, span.start), end: Math.min(i.end, span.end) }));
}

const total = (spans: TimeSpan[]) => spans.reduce((sum, s) => sum + (s.end - s.start), 0);

function dominant(intervals: StatusInterval[], span: TimeSpan): PersonStatus {
  const length = span.end - span.start;
  const by: Record<PersonStatus, number> = {
    free: total(coverage(intervals, span, "free")),
    busy: total(coverage(intervals, span, "busy")),
    sleep: total(coverage(intervals, span, "sleep")),
    unmarked: 0,
  };
  by.unmarked = length - by.free - by.busy - by.sleep;
  return (Object.entries(by) as [PersonStatus, number][]).sort((a, b) => b[1] - a[1])[0]![0];
}

function sharedFree(viewer: StatusInterval[], partner: StatusInterval[], span: TimeSpan): number {
  const a = coverage(viewer, span, "free");
  const b = coverage(partner, span, "free");
  return a.reduce((sum, x) => sum + b.reduce((s, y) => s + overlap(x, y), 0), 0);
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return DateTime.fromISO(date, { zone: "utc" }).plus({ days }).toISODate()!;
}

/** Monday of the week containing `instant`, on the clock of `zone`. */
export function mondayOf(instant: number, zone: string): LocalDate {
  return DateTime.fromMillis(instant, { zone }).startOf("week").toISODate()!;
}

export function buildHeatmapWeek({ weekStart, zone, viewer, partner, calls = [], days = 7 }: HeatmapInput): HeatmapDay[] {
  const result: HeatmapDay[] = [];
  for (let d = 0; d < days; d++) {
    const date = addDays(weekStart, d);
    const cells: HeatmapCell[] = [];
    for (let hour = 0; hour < 24; hour++) {
      const start = localToInstant(date, hour * 60, zone);
      const end = localToInstant(date, (hour + 1) * 60, zone);
      const span = { start, end };
      const base = { day: d, hour, start, end, partial: false, best: false, repeated: end - start > HOUR };

      if (end <= start) {
        cells.push({ ...base, state: "skipped", viewer: "unmarked", partner: "unmarked" });
        continue;
      }

      const viewerStatus = dominant(viewer, span);
      const partnerStatus = dominant(partner, span);
      const shared = sharedFree(viewer, partner, span);
      const booked = calls.some((c) => overlap(c, span) > 0);
      const anyFree = total(coverage(viewer, span, "free")) + total(coverage(partner, span, "free")) > 0;
      const sleep = Math.max(total(coverage(viewer, span, "sleep")), total(coverage(partner, span, "sleep")));
      const busy = total(coverage(viewer, span, "busy")) + total(coverage(partner, span, "busy"));

      const state: CellState = booked
        ? "booked"
        : shared > 0
          ? "both"
          : anyFree
            ? "one"
            : sleep * 2 >= end - start
              ? "asleep"
              : busy > 0 || sleep > 0
                ? "busy"
                : "unmarked";

      cells.push({
        ...base,
        state,
        partial: state === "both" && shared < end - start,
        viewer: viewerStatus,
        partner: partnerStatus,
      });
    }

    // Mark runs of two or more whole both-free hours as the day's best windows.
    const whole = (i: number) => cells[i]?.state === "both" && !cells[i]?.partial;
    for (let h = 0; h < cells.length; ) {
      if (!whole(h)) {
        h++;
        continue;
      }
      let end = h;
      while (whole(end + 1)) end++;
      if (end > h) for (let i = h; i <= end; i++) cells[i]!.best = true;
      h = end + 1;
    }

    result.push({
      date,
      weekday: weekdayFromLuxon(DateTime.fromISO(date, { zone: "utc" }).weekday),
      cells,
    });
  }
  return result;
}

// ─── Formatting helpers ──────────────────────────────────────────────────────

/** "Tue 2 Feb, 15:00–16:00" on the clock of `zone`. Ends at local midnight print as "24:00". */
export function formatSlot(span: TimeSpan, zone: string): string {
  const start = DateTime.fromMillis(span.start, { zone });
  const end = DateTime.fromMillis(span.end, { zone });
  const endText = end.hour === 0 && end.minute === 0 && span.end > span.start ? "24:00" : end.toFormat("HH:mm");
  return `${start.toFormat("ccc d LLL, HH:mm")}–${endText}`;
}

/** Today's date on the clock of `zone`. */
export function todayOn(zone: string, instant: number): LocalDate {
  return DateTime.fromMillis(instant, { zone }).toISODate()!;
}

/**
 * Headline for a run of `days` dates from `start`: the month ("December 2026",
 * or "Dec 2026 – Jan 2027" across months) and the range ("Wed 2 – Tue 8 Dec").
 */
export function windowLabel(start: LocalDate, days: number): { month: string; range: string } {
  const a = DateTime.fromISO(start, { zone: "utc" });
  const b = a.plus({ days: days - 1 });
  const sameMonth = a.month === b.month && a.year === b.year;
  const month = sameMonth
    ? a.toFormat("LLLL yyyy")
    : a.year === b.year
      ? `${a.toFormat("LLL")} – ${b.toFormat("LLL yyyy")}`
      : `${a.toFormat("LLL yyyy")} – ${b.toFormat("LLL yyyy")}`;
  const range = sameMonth
    ? `${a.toFormat("ccc d")} – ${b.toFormat("ccc d LLL")}`
    : `${a.toFormat("ccc d LLL")} – ${b.toFormat("ccc d LLL")}`;
  return { month, range };
}

/** Local hour (0–23) at `instant` on the clock of `zone`. */
export function hourIn(instant: number, zone: string): number {
  return DateTime.fromMillis(instant, { zone }).hour;
}

/**
 * The other clock's hour for each column, read on the first day shown, and
 * whether the gap between the two clocks changes during the week (DST).
 */
export function otherClockHours(
  days: HeatmapDay[],
  displayZone: string,
  otherZone: string,
): { hours: (number | null)[]; shifts: boolean } {
  const gap = (instant: number) =>
    DateTime.fromMillis(instant, { zone: otherZone }).offset - DateTime.fromMillis(instant, { zone: displayZone }).offset;
  const first = days[0]?.cells ?? [];
  const hours = first.map((c) => (c.state === "skipped" ? null : hourIn(c.start, otherZone)));
  const gaps = new Set(days.flatMap((d) => d.cells.filter((c) => c.state !== "skipped").map((c) => gap(c.start))));
  return { hours, shifts: gaps.size > 1 };
}

export interface Highlight {
  start: number;
  end: number;
  kind: "now" | "next" | "longest";
}

/**
 * The stretch to call out above the grid: the both-free stretch happening
 * now, else the next one this week, else (when the week shown is not the
 * current one) the longest one.
 */
export function pickHighlight(days: HeatmapDay[], now: number | null): Highlight | null {
  const runs: TimeSpan[] = [];
  for (const cell of days.flatMap((d) => d.cells)) {
    if (cell.state !== "both") continue;
    const last = runs.at(-1);
    if (last && last.end === cell.start) last.end = cell.end;
    else runs.push({ start: cell.start, end: cell.end });
  }
  if (runs.length === 0) return null;
  if (now !== null) {
    const current = runs.find((r) => r.start <= now && now < r.end);
    if (current) return { ...current, kind: "now" };
    const next = runs.find((r) => r.start > now);
    if (next) return { ...next, kind: "next" };
  }
  const longest = [...runs].sort((a, b) => b.end - b.start - (a.end - a.start))[0]!;
  return { ...longest, kind: "longest" };
}

// ─── One person's week on a chosen clock ─────────────────────────────────────

export interface PersonCell {
  hour: number;
  start: number;
  end: number;
  /** What the person is doing for most of this hour on the display clock. */
  status: PersonStatus | "skipped";
  repeated: boolean;
}

export interface PersonDay {
  date: LocalDate;
  weekday: Weekday;
  cells: PersonCell[];
}

/**
 * Buckets one person's labeled UTC intervals into the hours of local days on
 * the clock of `zone` (used to show the partner's week on the viewer's clock).
 */
export function buildPersonWeek(weekStart: LocalDate, zone: string, intervals: StatusInterval[], days = 7): PersonDay[] {
  return Array.from({ length: days }, (_, d) => {
    const date = addDays(weekStart, d);
    const cells = Array.from({ length: 24 }, (_, hour): PersonCell => {
      const start = localToInstant(date, hour * 60, zone);
      const end = localToInstant(date, (hour + 1) * 60, zone);
      if (end <= start) return { hour, start, end, status: "skipped", repeated: false };
      return { hour, start, end, status: dominant(intervals, { start, end }), repeated: end - start > HOUR };
    });
    return { date, weekday: weekdayFromLuxon(DateTime.fromISO(date, { zone: "utc" }).weekday), cells };
  });
}
