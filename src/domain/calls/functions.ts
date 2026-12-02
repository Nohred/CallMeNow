import { DateTime } from "luxon";
import { z } from "zod";
import type { AccountRecord } from "../account/store";
import { storedToRules } from "../availability/grid";
import type { StoredPerson } from "../availability/store";
import { requireAccounts, requireAvailability, requireCalls, type DomainContext } from "../context";
import { defineReadFunction, defineWriteFunction } from "../define";
import { DomainError } from "../errors";
import {
  IanaTimeZoneSchema,
  LocalDateSchema,
  LocalSpanSchema,
  LocalTimeSchema,
  UtcInstantSchema,
  type PersonSchedule,
} from "../schemas";
import { localToInstant, toLocalSpan, toUtcIso } from "../time/expand";
import type { Interval } from "../time/intervals";
import { localTimeToMinutes } from "../time/local";
import { commonFreeIntervals } from "../time/overlap";
import { callOccurrences, type CallTiming } from "./occurrences";
import type { CallRecord } from "./store";

/*
 * Calls: real instants stored in UTC. Weekly calls keep the local time of the
 * person who booked (or last moved) them. Booking outside shared free time is
 * allowed, with a warning.
 */

const DAY = 86_400_000;

export const DurationSchema = z
  .literal([15, 30, 45, 60])
  .describe("Length of the call in minutes: 15, 30, 45 or 60.");

export const RepeatSchema = z
  .enum(["none", "weekly"])
  .describe("\"none\" for a one-time call, \"weekly\" to repeat every week at the same local time.");

export const ClockSchema = z
  .enum(["mine", "partner"])
  .default("mine")
  .describe("Whose clock `date` and `time` are on: \"mine\" (default) or \"partner\".");

export const WarningSchema = z
  .enum(["outside_shared_free_time"])
  .describe("\"outside_shared_free_time\": at least one of you is not free for the whole call (it is still booked).");

const CallSchema = z
  .object({
    id: z.string().nullable().describe("Call id, or null in a preview of a new call."),
    start: UtcInstantSchema.describe("Start of the (first) call in UTC."),
    durationMinutes: z.number().int().describe("Length in minutes."),
    repeat: RepeatSchema,
    anchorTimeZone: IanaTimeZoneSchema.describe("Weekly calls repeat at the same local time in this zone (the booker's)."),
    bookedBy: z.enum(["me", "partner"]).describe("Who booked or last moved the call."),
    myLocal: LocalSpanSchema.describe("The (first) call on my clock."),
    partnerLocal: LocalSpanSchema.describe("The (first) call on my partner's clock."),
  })
  .describe("A call between the two partners.");

const OccurrenceSchema = z
  .object({
    callId: z.string().describe("Id of the call (the series, for weekly calls)."),
    start: UtcInstantSchema.describe("Start of this occurrence in UTC."),
    end: UtcInstantSchema.describe("End of this occurrence in UTC."),
    durationMinutes: z.number().int().describe("Length in minutes."),
    repeat: RepeatSchema,
    bookedBy: z.enum(["me", "partner"]).describe("Who booked or last moved the call."),
    myLocal: LocalSpanSchema.describe("This occurrence on my clock."),
    partnerLocal: LocalSpanSchema.describe("This occurrence on my partner's clock."),
  })
  .describe("One occurrence of a call.");

export interface People {
  me: AccountRecord["me"];
  partner: NonNullable<AccountRecord["partner"]>;
}

export async function loadPeople(ctx: DomainContext): Promise<People> {
  const account = await requireAccounts(ctx).getAccount();
  if (!account) throw new DomainError("no_profile");
  if (!account.partner) throw new DomainError("not_paired");
  return { me: account.me, partner: account.partner };
}

function toSchedule(person: StoredPerson): PersonSchedule {
  return {
    timeZone: person.timeZone,
    weeklyRules: storedToRules(person.rules),
    overrides: person.overrides.map((o) => ({
      date: o.date,
      start: `${String(Math.floor(o.startMin / 60)).padStart(2, "0")}:${String(o.startMin % 60).padStart(2, "0")}`,
      end: `${String(Math.floor(o.endMin / 60)).padStart(2, "0")}:${String(o.endMin % 60).padStart(2, "0")}`,
      status: o.status,
      ...(o.note ? { note: o.note } : {}),
    })),
  };
}

/** True when every occurrence in the next two weeks (at least the first) lies inside shared free time. */
export async function insideSharedFreeTime(ctx: DomainContext, timing: CallTiming): Promise<boolean> {
  const first = Date.parse(timing.startsAt);
  const window: Interval = { start: first, end: Math.max(first + timing.durationMin * 60_000, first + 14 * DAY) };
  const occurrences = callOccurrences(timing, window).filter((o, i) => i === 0 || o.start < ctx.now().toMillis() + 14 * DAY);
  const from = DateTime.fromMillis(first, { zone: "utc" }).minus({ days: 2 }).toISODate()!;
  const { me, partner } = await requireAvailability(ctx).getSchedules(from);
  if (!partner) return false;
  const free = commonFreeIntervals(toSchedule(me), toSchedule(partner), { start: window.start - DAY, end: window.end + DAY }, 0);
  return occurrences.every((o) => free.some((f) => f.start <= o.start && o.end <= f.end));
}

export function describeCall(timing: CallTiming, people: People): string {
  const start = Date.parse(timing.startsAt);
  const mine = DateTime.fromMillis(start, { zone: people.me.timeZone });
  const theirs = DateTime.fromMillis(start, { zone: people.partner.timeZone });
  const theirsDay = theirs.toISODate() === mine.toISODate() ? "" : ` ${theirs.toFormat("cccc")}`;
  const when =
    timing.recurrence === "weekly"
      ? `a weekly call on ${mine.toFormat("cccc")}s at ${mine.toFormat("HH:mm")} your time (${theirs.toFormat("HH:mm")}${theirsDay} for ${people.partner.displayName}), starting ${mine.toFormat("ccc d LLL")}`
      : `a call on ${mine.toFormat("ccc d LLL")} at ${mine.toFormat("HH:mm")} your time (${theirs.toFormat("HH:mm")}${theirsDay} for ${people.partner.displayName})`;
  let text = `${when}, ${timing.durationMin} min`;
  if (timing.recurrence === "weekly") {
    // Does the gap between the clocks change in the next year (DST in only one zone)?
    const gap = (ms: number) =>
      DateTime.fromMillis(ms, { zone: people.partner.timeZone }).offset - DateTime.fromMillis(ms, { zone: timing.timeZone }).offset;
    const gaps = new Set(Array.from({ length: 53 }, (_, w) => gap(start + w * 7 * DAY)));
    if (gaps.size > 1) {
      const other = timing.timeZone === people.me.timeZone ? people.partner.displayName : "you";
      text += `. The time for ${other} moves by an hour when the clocks change`;
    }
  }
  return text;
}

export function toCallOutput(record: Pick<CallRecord, "startsAt" | "durationMin" | "recurrence" | "timeZone"> & { id: string | null; bookedByMe: boolean }, people: People, now: number) {
  const next = callOccurrences(record, { start: now, end: now + 400 * DAY })[0];
  const first = next ?? { start: Date.parse(record.startsAt), end: Date.parse(record.startsAt) + record.durationMin * 60_000 };
  return {
    id: record.id,
    start: toUtcIso(first.start),
    durationMinutes: record.durationMin,
    repeat: record.recurrence,
    anchorTimeZone: record.timeZone,
    bookedBy: record.bookedByMe ? ("me" as const) : ("partner" as const),
    myLocal: toLocalSpan(first, people.me.timeZone),
    partnerLocal: toLocalSpan(first, people.partner.timeZone),
  };
}

export const whenInput = {
  date: LocalDateSchema.describe("Local date of the (first) call, on the clock given by `clock`."),
  time: LocalTimeSchema.refine((t) => t !== "24:00", "Use 00:00 of the next day.").describe(
    "Local start time \"HH:mm\", on the clock given by `clock`.",
  ),
  clock: ClockSchema,
};

export function startFrom(input: { date: string; time: string; clock: "mine" | "partner" }, people: People): string {
  const zone = input.clock === "mine" ? people.me.timeZone : people.partner.timeZone;
  return toUtcIso(localToInstant(input.date, localTimeToMinutes(input.time), zone));
}

export const WARNING_TEXT = " Heads-up: that’s outside the time you’re both free.";

// ─── scheduleCall ────────────────────────────────────────────────────────────

export const scheduleCall = defineWriteFunction({
  name: "scheduleCall",
  description:
    "Books a call between the two partners, one-time or weekly. Weekly calls repeat at the same local time on the booker's clock. Booking outside the time both are free is allowed but returns a warning.",
  input: z.object({
    ...whenInput,
    durationMinutes: DurationSchema.default(30),
    repeat: RepeatSchema.default("none"),
  }),
  output: z.object({
    call: CallSchema,
    warnings: z.array(WarningSchema).describe("Things worth knowing; the call is booked anyway."),
  }),
  async handler({ date, time, clock, durationMinutes, repeat, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const timing: CallTiming = {
      startsAt: startFrom({ date, time, clock }, people),
      durationMin: durationMinutes,
      recurrence: repeat,
      timeZone: people.me.timeZone,
    };
    if (Date.parse(timing.startsAt) < ctx.now().toMillis() - 60_000) throw new DomainError("in_the_past");
    const warnings = (await insideSharedFreeTime(ctx, timing)) ? [] : (["outside_shared_free_time"] as const);

    let record: { id: string | null; bookedByMe: boolean } & CallTiming = { ...timing, id: null, bookedByMe: true };
    if (!dryRun) {
      const saved = await requireCalls(ctx).scheduleCall(timing, ctx.source, { date, time, clock, durationMinutes, repeat });
      record = saved;
    }
    return {
      call: toCallOutput(record, people, Date.parse(timing.startsAt)),
      warnings: [...warnings],
      applied: !dryRun,
      summary: `${dryRun ? "Would book" : "Booked"} ${describeCall(timing, people)}.${warnings.length ? WARNING_TEXT : ""}`,
    };
  },
});

// ─── rescheduleCall ──────────────────────────────────────────────────────────

export const rescheduleCall = defineWriteFunction({
  name: "rescheduleCall",
  description:
    "Moves a booked call (for a weekly call, the whole series) to a new date and time, and optionally changes its length or repetition. The call then follows the clock of the person who moved it.",
  input: z.object({
    callId: z.uuid().describe("Id of the call to move, from listUpcomingCalls."),
    ...whenInput,
    durationMinutes: DurationSchema.optional().describe("New length in minutes (15, 30, 45 or 60); omit to keep it."),
    repeat: RepeatSchema.optional().describe("New repetition; omit to keep it."),
  }),
  output: z.object({
    call: CallSchema,
    warnings: z.array(WarningSchema).describe("Things worth knowing; the call is moved anyway."),
  }),
  async handler({ callId, date, time, clock, durationMinutes, repeat, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const store = requireCalls(ctx);
    const current = await store.getCall(callId);
    if (!current || current.status !== "scheduled") throw new DomainError("call_not_found");
    const timing: CallTiming = {
      startsAt: startFrom({ date, time, clock }, people),
      durationMin: durationMinutes ?? current.durationMin,
      recurrence: repeat ?? current.recurrence,
      timeZone: people.me.timeZone,
    };
    if (Date.parse(timing.startsAt) < ctx.now().toMillis() - 60_000) throw new DomainError("in_the_past");
    const warnings = (await insideSharedFreeTime(ctx, timing)) ? [] : (["outside_shared_free_time"] as const);
    let record: { id: string | null; bookedByMe: boolean } & CallTiming = { ...timing, id: callId, bookedByMe: true };
    if (!dryRun) {
      record = await store.updateCall(callId, timing, "rescheduleCall", ctx.source, {
        callId,
        date,
        time,
        clock,
        durationMinutes: timing.durationMin,
        repeat: timing.recurrence,
      });
    }
    return {
      call: toCallOutput(record, people, Date.parse(timing.startsAt)),
      warnings: [...warnings],
      applied: !dryRun,
      summary: `${dryRun ? "Would move" : "Moved"} the call to ${describeCall(timing, people)}.${warnings.length ? WARNING_TEXT : ""}`,
    };
  },
});

// ─── cancelCall ──────────────────────────────────────────────────────────────

export const cancelCall = defineWriteFunction({
  name: "cancelCall",
  description: "Cancels a booked call. For a weekly call, the whole series is cancelled.",
  input: z.object({
    callId: z.uuid().describe("Id of the call to cancel, from listUpcomingCalls."),
  }),
  output: z.object({
    call: CallSchema.describe("The call that is (or would be) cancelled."),
  }),
  async handler({ callId, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const store = requireCalls(ctx);
    const current = await store.getCall(callId);
    if (!current || current.status !== "scheduled") throw new DomainError("call_not_found");
    if (!dryRun) await store.updateCall(callId, { status: "cancelled" }, "cancelCall", ctx.source, { callId });
    const what = current.recurrence === "weekly" ? "every week of " : "";
    return {
      call: toCallOutput(current, people, ctx.now().toMillis()),
      applied: !dryRun,
      summary: `${dryRun ? "Would cancel" : "Cancelled"} ${what}${describeCall(current, people)}.`,
    };
  },
});

// ─── listUpcomingCalls ───────────────────────────────────────────────────────

export const listUpcomingCalls = defineReadFunction({
  name: "listUpcomingCalls",
  description:
    "Lists the calls coming up in the next days (weekly calls expanded into each occurrence), each on both partners' clocks. Calls in progress are included.",
  input: z.object({
    days: z.number().int().min(1).max(60).default(14).describe("How many days ahead to look (1–60)."),
  }),
  output: z.object({
    occurrences: z.array(OccurrenceSchema).describe("Upcoming occurrences, sorted by start."),
  }),
  async handler({ days }, ctx) {
    const people = await loadPeople(ctx);
    const now = ctx.now().toMillis();
    const window = { start: now, end: now + days * DAY };
    const calls = await requireCalls(ctx).listCalls();
    const occurrences = calls
      .filter((c) => c.status === "scheduled")
      .flatMap((c) =>
        callOccurrences(c, window).map((o) => ({
          callId: c.id,
          start: toUtcIso(o.start),
          end: toUtcIso(o.end),
          durationMinutes: c.durationMin,
          repeat: c.recurrence,
          bookedBy: c.bookedByMe ? ("me" as const) : ("partner" as const),
          myLocal: toLocalSpan(o, people.me.timeZone),
          partnerLocal: toLocalSpan(o, people.partner.timeZone),
        })),
      )
      .sort((a, b) => a.start.localeCompare(b.start));
    const first = occurrences[0];
    return {
      occurrences,
      summary:
        occurrences.length === 0
          ? `No calls in the next ${days} days.`
          : `${occurrences.length} ${occurrences.length === 1 ? "call" : "calls"} in the next ${days} days; the next is ${DateTime.fromISO(first!.start).setZone(people.me.timeZone).toFormat("ccc d LLL 'at' HH:mm")} your time.`,
    };
  },
});
