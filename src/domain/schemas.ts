import { DateTime, IANAZone } from "luxon";
import { z } from "zod";
import {
  WEEKDAYS,
  findOverlap,
  minutesToLocalTime,
  nextWeekday,
  splitAcrossMidnight,
  type DayPiece,
  type Weekday,
} from "./time/local";

/*
 * Shared Zod schemas for the domain layer. Inputs use the vocabulary people use
 * ("monday", "09:00", "Europe/Amsterdam"), never raw UTC. Every field carries a
 * .describe() so the schemas convert into self-documenting LLM tool definitions.
 */

export const WeekdaySchema = z
  .enum(WEEKDAYS)
  .describe("Day of the week, lowercase English name, e.g. \"monday\".");

export const LocalTimeSchema = z
  .string()
  .regex(/^(?:(?:[01]\d|2[0-3]):[0-5]\d|24:00)$/, "Use 24-hour \"HH:mm\" between 00:00 and 24:00.")
  .describe("Local wall-clock time in 24-hour \"HH:mm\" format. \"24:00\" means the end of the day.");

/** "2027-02-30" → false. Pure check, independent of Luxon's throwOnInvalid setting. */
function isRealCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export const LocalDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Use \"yyyy-MM-dd\".")
  .refine(isRealCalendarDate, "Not a real calendar date.")
  .describe("Calendar date in the person's own time zone, \"yyyy-MM-dd\".");

export const IanaTimeZoneSchema = z
  .string()
  .min(1)
  .max(64)
  .refine((tz) => IANAZone.isValidZone(tz), "Not a valid IANA time zone.")
  .describe("IANA time zone name, e.g. \"America/Mexico_City\" or \"Europe/Amsterdam\".");

export const AvailabilityStatusSchema = z
  .enum(["busy", "sleep", "free"])
  .describe("What the person is doing in this block. Only \"free\" counts toward common free time.");

export const UtcInstantSchema = z
  .iso.datetime()
  .describe("Exact instant in UTC, ISO 8601 (e.g. \"2027-03-28T13:00:00Z\").");

export type LocalTime = z.infer<typeof LocalTimeSchema>;
export type LocalDate = z.infer<typeof LocalDateSchema>;
export type IanaTimeZone = z.infer<typeof IanaTimeZoneSchema>;
export type AvailabilityStatus = z.infer<typeof AvailabilityStatusSchema>;

const blockTimes = {
  start: LocalTimeSchema.refine((t) => t !== "24:00", "A block cannot start at 24:00.").describe(
    "Local start time \"HH:mm\" (inclusive).",
  ),
  end: LocalTimeSchema.describe(
    "Local end time \"HH:mm\" (exclusive). If it is earlier than or equal to start, the block continues past midnight into the next day.",
  ),
};

const notEmpty = (b: { start: string; end: string }) => b.start !== b.end;
const notEmptyMessage = "Start and end must differ. Use 00:00–24:00 for a whole day.";

export const WeeklyRuleSchema = z
  .object({
    weekday: WeekdaySchema.describe("Day of the week on which the block starts."),
    ...blockTimes,
    status: AvailabilityStatusSchema,
  })
  .refine(notEmpty, notEmptyMessage)
  .describe("A block of the person's typical week, in their own local time.");

export const OverrideSchema = z
  .object({
    date: LocalDateSchema.describe("Local date on which the exception starts, \"yyyy-MM-dd\"."),
    ...blockTimes,
    status: AvailabilityStatusSchema,
    note: z
      .string()
      .max(200)
      .optional()
      .describe("Optional short reason, e.g. \"Exam\" or \"Flight to Mexico\"."),
  })
  .refine(notEmpty, notEmptyMessage)
  .describe("A one-off exception that replaces the typical week for its time span only.");

export type WeeklyRule = z.infer<typeof WeeklyRuleSchema>;
export type Override = z.infer<typeof OverrideSchema>;

/** Splits weekly rules into same-day pieces keyed by weekday. */
export function weeklyRulePieces(
  rules: WeeklyRule[],
): Array<DayPiece & { weekday: Weekday; status: AvailabilityStatus; ruleIndex: number }> {
  return rules.flatMap((rule, ruleIndex) =>
    splitAcrossMidnight(rule.start, rule.end).map((piece) => ({
      ...piece,
      weekday: piece.dayOffset === 0 ? rule.weekday : nextWeekday(rule.weekday),
      status: rule.status,
      ruleIndex,
    })),
  );
}

/** Splits overrides into same-day pieces keyed by date. */
export function overridePieces(
  overrides: Override[],
): Array<DayPiece & { date: string; status: AvailabilityStatus; overrideIndex: number }> {
  return overrides.flatMap((o, overrideIndex) =>
    splitAcrossMidnight(o.start, o.end).map((piece) => ({
      ...piece,
      date:
        piece.dayOffset === 0
          ? o.date
          : DateTime.fromISO(o.date, { zone: "utc" }).plus({ days: 1 }).toISODate()!,
      status: o.status,
      overrideIndex,
    })),
  );
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const map = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    map.set(k, [...(map.get(k) ?? []), item]);
  }
  return map;
}

const describePiece = (p: { startMin: number; endMin: number }) =>
  `${minutesToLocalTime(p.startMin)}–${minutesToLocalTime(p.endMin)}`;

export const WeeklyRulesSchema = z
  .array(WeeklyRuleSchema)
  .max(200)
  .superRefine((rules, ctx) => {
    for (const [weekday, pieces] of groupBy(weeklyRulePieces(rules), (p) => p.weekday)) {
      const clash = findOverlap(pieces);
      if (clash) {
        ctx.addIssue({
          code: "custom",
          message: `Blocks overlap on ${weekday}: ${describePiece(clash[0])} and ${describePiece(clash[1])}.`,
          path: [clash[1].ruleIndex],
        });
      }
    }
  })
  .describe(
    "The person's typical week. Blocks must not overlap; time not covered by any block counts as not free.",
  );

export const OverridesSchema = z
  .array(OverrideSchema)
  .max(500)
  .superRefine((overrides, ctx) => {
    for (const [date, pieces] of groupBy(overridePieces(overrides), (p) => p.date)) {
      const clash = findOverlap(pieces);
      if (clash) {
        ctx.addIssue({
          code: "custom",
          message: `Exceptions overlap on ${date}: ${describePiece(clash[0])} and ${describePiece(clash[1])}.`,
          path: [clash[1].overrideIndex],
        });
      }
    }
  })
  .describe("Date-specific exceptions. They must not overlap each other.");

export const PersonScheduleSchema = z
  .object({
    timeZone: IanaTimeZoneSchema.describe("The person's IANA time zone; all their times are local to it."),
    weeklyRules: WeeklyRulesSchema,
    overrides: OverridesSchema.default([]),
  })
  .describe("One person's availability: typical week plus exceptions, in their own local time.");

export type PersonSchedule = z.infer<typeof PersonScheduleSchema>;

/** A UTC span rendered in one person's local time. */
export const LocalSpanSchema = z
  .object({
    timeZone: IanaTimeZoneSchema.describe("Time zone these local values are expressed in."),
    date: LocalDateSchema.describe("Local date on which the span starts."),
    weekday: WeekdaySchema.describe("Local weekday on which the span starts."),
    startTime: LocalTimeSchema.describe("Local start time."),
    endDate: LocalDateSchema.describe(
      "Local date on which the span ends. Equals `date` unless the span crosses local midnight.",
    ),
    endTime: LocalTimeSchema.describe("Local end time. \"24:00\" means the end of `date`."),
  })
  .describe("A span of time as seen on one person's clock.");

export type LocalSpan = z.infer<typeof LocalSpanSchema>;
