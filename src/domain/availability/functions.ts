import { DateTime } from "luxon";
import { z } from "zod";
import { requireAvailability, type DomainContext } from "../context";
import { defineReadFunction, defineWriteFunction } from "../define";
import { DomainError } from "../errors";
import {
  AvailabilityStatusSchema,
  IanaTimeZoneSchema,
  LocalDateSchema,
  LocalTimeSchema,
  WeekdaySchema,
  WeeklyRuleSchema,
  WeeklyRulesSchema,
  type LocalDate,
} from "../schemas";
import { findOverlap, localTimeToMinutes, minutesToLocalTime, WEEKDAYS } from "../time/local";
import {
  changedWeekdays,
  describeDay,
  describeWeek,
  formatDate,
  normalizeDay,
  rulesToStored,
  storedToRules,
} from "./grid";
import type { DayBlock, StoredOverride, StoredPerson } from "./store";

/*
 * Availability functions: the typical week (weekly rules) and date exceptions
 * (overrides), always in the owner's local time. They act as the signed-in
 * caller; the partner's schedule is readable but never writable.
 */

/** Exceptions are loaded from one day before "today" (UTC), which covers every time zone's today. */
export function overridesFromDate(ctx: DomainContext): LocalDate {
  return ctx.now().toUTC().minus({ days: 1 }).toISODate()!;
}

function todayIn(ctx: DomainContext, zone: string): LocalDate {
  return ctx.now().setZone(zone).toISODate()!;
}

const dayBlockSchema = z
  .object({
    start: LocalTimeSchema.refine((t) => t !== "24:00", "A block cannot start at 24:00.").describe(
      "Local start time \"HH:mm\" (inclusive).",
    ),
    end: LocalTimeSchema.describe("Local end time \"HH:mm\" (exclusive), later than start. \"24:00\" = end of the day."),
    status: AvailabilityStatusSchema,
  })
  .refine((b) => localTimeToMinutes(b.end) > localTimeToMinutes(b.start), "The end must be later than the start.")
  .describe("A block within a single local day.");

const ExceptionSchema = z
  .object({
    date: LocalDateSchema.describe("Local date of the exception, \"yyyy-MM-dd\"."),
    start: LocalTimeSchema.describe("Local start time."),
    end: LocalTimeSchema.describe("Local end time; \"24:00\" = end of the day."),
    status: AvailabilityStatusSchema,
    note: z.string().nullable().describe("Optional short reason, or null."),
  })
  .describe("One block of a date exception, in the owner's local time.");

const PersonAvailabilitySchema = z
  .object({
    displayName: z.string().describe("The person's display name."),
    timeZone: IanaTimeZoneSchema.describe("The person's IANA time zone; all their times are local to it."),
    hasTypicalWeek: z.boolean().describe("False when the person has never saved a typical week."),
    weeklyRules: z.array(WeeklyRuleSchema).describe("The typical week as same-day blocks, sorted."),
    exceptions: z.array(ExceptionSchema).describe("Date exceptions from yesterday onward, sorted."),
  })
  .describe("One person's availability in their own local time.");

function toPersonOutput(person: StoredPerson) {
  return {
    displayName: person.displayName,
    timeZone: person.timeZone,
    hasTypicalWeek: person.rules.length > 0,
    weeklyRules: storedToRules(person.rules),
    exceptions: [...person.overrides]
      .sort((a, b) => a.date.localeCompare(b.date) || a.startMin - b.startMin)
      .map((o) => ({
        date: o.date,
        start: minutesToLocalTime(o.startMin),
        end: minutesToLocalTime(o.endMin),
        status: o.status,
        note: o.note,
      })),
  };
}

// ─── getMyAvailability ───────────────────────────────────────────────────────

export const getMyAvailability = defineReadFunction({
  name: "getMyAvailability",
  description:
    "Returns the signed-in person's typical week and upcoming date exceptions, and their partner's (read-only), each in that person's own local time and time zone.",
  input: z.object({}).describe("No input: always the signed-in person and their partner."),
  output: z.object({
    me: PersonAvailabilitySchema.describe("The signed-in person."),
    partner: PersonAvailabilitySchema.nullable().describe("The partner, or null when not paired."),
  }),
  async handler(_input, ctx) {
    const { me, partner } = await requireAvailability(ctx).getSchedules(overridesFromDate(ctx));
    const mine = toPersonOutput(me);
    const theirs = partner ? toPersonOutput(partner) : null;
    const part = (p: ReturnType<typeof toPersonOutput>, who: string) =>
      p.hasTypicalWeek
        ? `${who} typical week: ${describeWeek(rulesToStored(p.weeklyRules, false))} (${p.timeZone}); ${p.exceptions.length} exception ${p.exceptions.length === 1 ? "block" : "blocks"} ahead.`
        : `${who} typical week is not set yet.`;
    return {
      me: mine,
      partner: theirs,
      summary: [part(mine, "Your"), theirs ? part(theirs, `${theirs.displayName}’s`) : "No partner yet."].join(" "),
    };
  },
});

// ─── setWeeklyAvailability ───────────────────────────────────────────────────

export const setWeeklyAvailability = defineWriteFunction({
  name: "setWeeklyAvailability",
  description:
    "Replaces the signed-in person's whole typical week. Give the busy and asleep blocks in their own local time (e.g. Monday–Friday 09:00–18:00 busy, every day 23:00–07:00 asleep). By default every hour not covered is saved as free.",
  input: z.object({
    rules: WeeklyRulesSchema.describe(
      "The new typical week. Blocks must not overlap. A block whose end is earlier than its start continues past midnight.",
    ),
    unmarkedTime: z
      .enum(["free", "unmarked"])
      .default("free")
      .describe("What time not covered by any block means: \"free\" (default) or left \"unmarked\" (counts as not free)."),
  }),
  output: z.object({
    weeklyRules: z.array(WeeklyRuleSchema).describe("The typical week as saved (or as it would be saved), same-day blocks."),
    changedDays: z.array(WeekdaySchema).describe("Weekdays whose blocks change."),
  }),
  async handler({ rules, unmarkedTime, dryRun }, ctx) {
    const store = requireAvailability(ctx);
    const { me } = await store.getSchedules(overridesFromDate(ctx));
    const next = rulesToStored(rules, unmarkedTime === "free");
    const changed = changedWeekdays(me.rules, next);
    const weeklyRules = storedToRules(next);
    const changedDays = changed.map((d) => WEEKDAYS[d]!);

    if (changed.length === 0 && me.rules.length > 0) {
      return { weeklyRules, changedDays, applied: false, summary: "Nothing changes: your typical week already looks like that." };
    }
    if (!dryRun) await store.replaceWeeklyRules(next, ctx.source, { rules, unmarkedTime });

    const verb = dryRun ? "Would save" : "Saved";
    const detail = describeWeek(next, changed.length > 0 ? changed : undefined);
    return {
      weeklyRules,
      changedDays,
      applied: !dryRun,
      summary: `${verb} your typical week. ${changed.length === 7 || me.rules.length === 0 ? "Every day" : `Changes`}: ${detail}.`,
    };
  },
});

// ─── addAvailabilityOverride ─────────────────────────────────────────────────

export const addAvailabilityOverride = defineWriteFunction({
  name: "addAvailabilityOverride",
  description:
    "Marks one specific local date differently from the typical week (travel, an exam, a party). Replaces any earlier exception on that date. Times are in the person's own time zone.",
  input: z.object({
    date: LocalDateSchema.describe("The local date to change, \"yyyy-MM-dd\". Today or later, up to a year ahead."),
    blocks: z
      .array(dayBlockSchema)
      .max(48)
      .describe("Blocks for that date. They must not overlap. Empty plus restOfDay \"free\" makes the whole day free."),
    restOfDay: z
      .enum(["free", "typicalWeek"])
      .default("typicalWeek")
      .describe("What the rest of the day follows: \"typicalWeek\" (default) or \"free\"."),
    note: z.string().trim().max(200).optional().describe("Optional short reason shown to both, e.g. \"Exam\"."),
  }),
  output: z.object({
    date: LocalDateSchema.describe("The date that changes."),
    exceptions: z.array(ExceptionSchema).describe("The exception blocks saved (or that would be saved) for that date."),
    replacedBlocks: z.number().int().describe("How many earlier exception blocks on that date are replaced."),
  }),
  async handler({ date, blocks, restOfDay, note, dryRun }, ctx) {
    const store = requireAvailability(ctx);
    const { me } = await store.getSchedules(date);
    const today = todayIn(ctx, me.timeZone);
    if (date < today) throw new DomainError("in_the_past", "That date has already passed.");
    if (date > DateTime.fromISO(today, { zone: "utc" }).plus({ years: 1 }).toISODate()!) {
      throw new DomainError("invalid_input", "Pick a date within the next year.");
    }
    const pieces: DayBlock[] = blocks.map((b) => ({
      startMin: localTimeToMinutes(b.start),
      endMin: localTimeToMinutes(b.end),
      status: b.status,
    }));
    const clash = findOverlap(pieces);
    if (clash) throw new DomainError("invalid_input", "Blocks overlap. Give each hour only one status.");

    const normalized = normalizeDay(pieces, restOfDay === "free");
    if (normalized.length === 0) {
      throw new DomainError("invalid_input", "Give at least one block, or use clearAvailability to go back to the typical week.");
    }
    const replaced = me.overrides.filter((o: StoredOverride) => o.date === date).length;
    const noteValue = note && note.length > 0 ? note : null;
    if (!dryRun) {
      await store.replaceDayOverrides(
        date,
        normalized.map((b) => ({ ...b, note: noteValue })),
        ctx.source,
        { date, blocks, restOfDay, note: noteValue },
      );
    }
    const rest = restOfDay === "free" ? "" : " The rest of the day follows your typical week.";
    return {
      date,
      exceptions: normalized.map((b) => ({
        date,
        start: minutesToLocalTime(b.startMin),
        end: minutesToLocalTime(b.endMin),
        status: b.status,
        note: noteValue,
      })),
      replacedBlocks: replaced,
      applied: !dryRun,
      summary: `${dryRun ? "Would mark" : "Marked"} ${formatDate(date)}${noteValue ? ` (${noteValue})` : ""}: ${describeDay(normalized)}.${rest}`,
    };
  },
});

// ─── clearAvailability ───────────────────────────────────────────────────────

export const clearAvailability = defineWriteFunction({
  name: "clearAvailability",
  description:
    "Removes the signed-in person's date exceptions in a range of local dates (those days follow the typical week again), or erases their whole typical week.",
  input: z.object({
    scope: z
      .enum(["exceptions", "typicalWeek"])
      .describe("\"exceptions\": remove date exceptions between fromDate and toDate. \"typicalWeek\": erase the typical week."),
    fromDate: LocalDateSchema.optional().describe("First local date to clear (exceptions only). Defaults to today."),
    toDate: LocalDateSchema.optional().describe("Last local date to clear, inclusive (exceptions only). Defaults to fromDate."),
  }),
  output: z.object({
    removedBlocks: z.number().int().describe("How many blocks are (or would be) removed."),
  }),
  async handler({ scope, fromDate, toDate, dryRun }, ctx) {
    const store = requireAvailability(ctx);
    if (scope === "typicalWeek") {
      const { me } = await store.getSchedules(overridesFromDate(ctx));
      const count = me.rules.length;
      if (!dryRun && count > 0) await store.clearAvailability("typicalWeek", null, ctx.source, { scope });
      return {
        removedBlocks: count,
        applied: !dryRun && count > 0,
        summary:
          count === 0
            ? "Nothing to clear: your typical week is empty."
            : `${dryRun ? "Would erase" : "Erased"} your typical week (${count} ${count === 1 ? "block" : "blocks"}).`,
      };
    }

    const probe = await store.getSchedules(fromDate ?? overridesFromDate(ctx));
    const from = fromDate ?? todayIn(ctx, probe.me.timeZone);
    const to = toDate ?? from;
    if (to < from) throw new DomainError("invalid_input", "The last date must not be before the first.");
    if (DateTime.fromISO(to).diff(DateTime.fromISO(from), "days").days > 366) {
      throw new DomainError("invalid_input", "Clear at most one year at a time.");
    }
    const { me } = fromDate ? probe : await store.getSchedules(from);
    const removed = me.overrides.filter((o) => o.date >= from && o.date <= to);
    const count = removed.length;
    const dates = [...new Set(removed.map((o) => o.date))].sort();
    const range = from === to ? formatDate(from) : `${formatDate(from)} – ${formatDate(to)}`;
    if (!dryRun && count > 0) {
      await store.clearAvailability("exceptions", { fromDate: from, toDate: to }, ctx.source, { scope, fromDate: from, toDate: to });
    }
    const what =
      dates.length === 1
        ? `the exception on ${formatDate(dates[0]!)}; that day follows`
        : `the exceptions on ${dates.length} days (${range}); those days follow`;
    return {
      removedBlocks: count,
      applied: !dryRun && count > 0,
      summary:
        count === 0
          ? `No exceptions on ${range}; it already follows your typical week.`
          : `${dryRun ? "Would remove" : "Removed"} ${what} your typical week again.`,
    };
  },
});
