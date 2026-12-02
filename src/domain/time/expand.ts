import { DateTime } from "luxon";
import { z } from "zod";
import { defineReadFunction } from "../define";
import {
  AvailabilityStatusSchema,
  LocalDateSchema,
  LocalSpanSchema,
  PersonScheduleSchema,
  UtcInstantSchema,
  overridePieces,
  weeklyRulePieces,
  type AvailabilityStatus,
  type LocalDate,
  type LocalSpan,
  type PersonSchedule,
} from "../schemas";
import {
  clipToWindow,
  duration,
  mergeLabeled,
  subtractInterval,
  type Interval,
  type Labeled,
} from "./intervals";
import { MINUTES_PER_DAY, minutesToLocalTime, weekdayFromLuxon, type Weekday } from "./local";

/*
 * Time zone core. Rule: availability is stored as local wall-clock time + the
 * owner's IANA zone; it only becomes real UTC instants here, date by date, so
 * DST is applied by Luxon and never by adding hour offsets by hand.
 *
 * DST behaviour (Luxon):
 * - A local time that does not exist (spring-forward gap) is shifted forward
 *   by the gap, so a block inside the gap collapses to nothing.
 * - A local time that occurs twice (fall-back) resolves to its first occurrence.
 */

/** Plain calendar date (no zone) → the same date shifted by `days`. */
function addDays(date: LocalDate, days: number): LocalDate {
  return DateTime.fromISO(date, { zone: "utc" }).plus({ days }).toISODate()!;
}

/** Instant (epoch ms) of `minutes` after local midnight of `date` in `zone`. 1440 = next midnight. */
export function localToInstant(date: LocalDate, minutes: number, zone: string): number {
  const dayShift = Math.floor(minutes / MINUTES_PER_DAY);
  const rest = minutes - dayShift * MINUTES_PER_DAY;
  const d = DateTime.fromISO(addDays(date, dayShift), { zone: "utc" });
  const local = DateTime.fromObject(
    { year: d.year, month: d.month, day: d.day, hour: Math.floor(rest / 60), minute: rest % 60 },
    { zone },
  );
  // Ambiguous wall time (fall-back): Luxon may pick either occurrence; always take the first.
  return Math.min(...local.getPossibleOffsets().map((dt) => dt.toMillis()), local.toMillis());
}

/** Window covering whole local days [fromDate 00:00, fromDate + days 00:00) in `zone`. */
export function localDaysWindow(fromDate: LocalDate, days: number, zone: string): Interval {
  return {
    start: localToInstant(fromDate, 0, zone),
    end: localToInstant(addDays(fromDate, days), 0, zone),
  };
}

/**
 * Expands a person's typical week + exceptions into labeled UTC intervals that
 * cover `window`. Unmarked time produces no interval.
 */
export function expandScheduleToUtc(
  person: PersonSchedule,
  window: Interval,
): Labeled<AvailabilityStatus>[] {
  const zone = person.timeZone;
  // Pad by one local day on each side: blocks crossing midnight and the other
  // person's offset can pull neighbouring days into the window.
  const firstDate = addDays(DateTime.fromMillis(window.start, { zone }).toISODate()!, -1);
  const lastDate = addDays(DateTime.fromMillis(window.end, { zone }).toISODate()!, 1);

  const piecesByWeekday = new Map<Weekday, ReturnType<typeof weeklyRulePieces>>();
  for (const piece of weeklyRulePieces(person.weeklyRules)) {
    piecesByWeekday.set(piece.weekday, [...(piecesByWeekday.get(piece.weekday) ?? []), piece]);
  }

  let intervals: Labeled<AvailabilityStatus>[] = [];
  for (let date = firstDate; date <= lastDate; date = addDays(date, 1)) {
    const weekday = weekdayFromLuxon(DateTime.fromISO(date, { zone: "utc" }).weekday);
    for (const piece of piecesByWeekday.get(weekday) ?? []) {
      intervals.push({
        start: localToInstant(date, piece.startMin, zone),
        end: localToInstant(date, piece.endMin, zone),
        label: piece.status,
      });
    }
  }

  // Exceptions paint over the typical week for their own span only.
  for (const piece of overridePieces(person.overrides)) {
    if (piece.date < firstDate || piece.date > lastDate) continue;
    const cut = {
      start: localToInstant(piece.date, piece.startMin, zone),
      end: localToInstant(piece.date, piece.endMin, zone),
    };
    intervals = subtractInterval(intervals, cut);
    intervals.push({ ...cut, label: piece.status });
  }

  return clipToWindow(mergeLabeled(intervals), window);
}

/** Renders a UTC interval on one person's clock. A span ending at local midnight ends at "24:00". */
export function toLocalSpan(interval: Interval, zone: string): LocalSpan {
  const start = DateTime.fromMillis(interval.start, { zone });
  const end = DateTime.fromMillis(interval.end, { zone });
  const endsAtMidnight = end.hour === 0 && end.minute === 0 && interval.end > interval.start;
  const endDate = endsAtMidnight ? addDays(end.toISODate()!, -1) : end.toISODate()!;
  return {
    timeZone: zone,
    date: start.toISODate()!,
    weekday: weekdayFromLuxon(start.weekday),
    startTime: start.toFormat("HH:mm"),
    endDate,
    endTime: endsAtMidnight ? minutesToLocalTime(MINUTES_PER_DAY) : end.toFormat("HH:mm"),
  };
}

export function toUtcIso(ms: number): string {
  return DateTime.fromMillis(ms, { zone: "utc" }).toISO({ suppressMilliseconds: true })!;
}

/** 5_400_000 → "1.5 h"; 1_800_000 → "30 min". */
export function formatDuration(ms: number): string {
  const minutes = Math.round(ms / 60_000);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.round((minutes / 60) * 10) / 10;
  return `${hours} h`;
}

export const expandWeeklyAvailability = defineReadFunction({
  name: "expandWeeklyAvailability",
  description:
    "Turns one person's typical week and date exceptions (local times in their own time zone) into exact UTC intervals for a range of their local days, applying daylight saving time automatically.",
  input: z.object({
    schedule: PersonScheduleSchema,
    fromDate: LocalDateSchema.describe("First local day to expand, in the schedule's time zone."),
    days: z
      .number()
      .int()
      .min(1)
      .max(31)
      .describe("How many consecutive local days to expand, starting at fromDate (1–31)."),
  }),
  output: z.object({
    intervals: z
      .array(
        z
          .object({
            start: UtcInstantSchema.describe("Start of the interval in UTC (inclusive)."),
            end: UtcInstantSchema.describe("End of the interval in UTC (exclusive)."),
            status: AvailabilityStatusSchema,
            local: LocalSpanSchema.describe("The same interval on the person's own clock."),
          })
          .describe("A continuous block with a single status."),
      )
      .describe("Sorted, non-overlapping intervals. Gaps are unmarked time."),
  }),
  async handler({ schedule, fromDate, days }) {
    const window = localDaysWindow(fromDate, days, schedule.timeZone);
    const intervals = expandScheduleToUtc(schedule, window);

    const totals: Record<AvailabilityStatus, number> = { free: 0, busy: 0, sleep: 0 };
    for (const i of intervals) totals[i.label] += duration(i);
    const unmarked = duration(window) - totals.free - totals.busy - totals.sleep;
    const parts = [
      `${formatDuration(totals.free)} free`,
      `${formatDuration(totals.busy)} busy`,
      `${formatDuration(totals.sleep)} asleep`,
      ...(unmarked > 0 ? [`${formatDuration(unmarked)} unmarked`] : []),
    ];

    return {
      intervals: intervals.map((i) => ({
        start: toUtcIso(i.start),
        end: toUtcIso(i.end),
        status: i.label,
        local: toLocalSpan(i, schedule.timeZone),
      })),
      summary: `${days} ${days === 1 ? "day" : "days"} from ${fromDate} (${schedule.timeZone}): ${parts.join(", ")}.`,
    };
  },
});
