import { DateTime } from "luxon";
import { z } from "zod";
import {
  DurationSchema,
  RepeatSchema,
  WARNING_TEXT,
  WarningSchema,
  describeCall,
  insideSharedFreeTime,
  loadPeople,
  startFrom,
  whenInput,
  type People,
} from "../calls/functions";
import type { CallTiming } from "../calls/occurrences";
import { requireRequests, type DomainContext } from "../context";
import { defineReadFunction, defineWriteFunction } from "../define";
import { DomainError } from "../errors";
import { LocalSpanSchema, UtcInstantSchema } from "../schemas";
import { toLocalSpan, toUtcIso } from "../time/expand";
import { callAnswerEmail, callRequestEmail } from "./email";
import type { CallRequestRecord, MailMessage } from "./store";

/*
 * Call requests: ask your partner for a call instead of booking it outright.
 * The partner gets an email and answers in the app; accepting books the call
 * on the asker's clock. Email is best effort: the request is saved either way
 * and shows up in the app.
 */

const DAY = 86_400_000;

const NoteSchema = z
  .string()
  .trim()
  .max(200, "Use 200 characters or fewer.")
  .refine((note) => !/[\u0000-\u001f\u007f]/.test(note), "Use letters, numbers and punctuation only.")
  .describe("Optional short message for the partner, e.g. \"Movie night?\" (up to 200 characters).");

const RequestStatusSchema = z
  .enum(["pending", "accepted", "declined", "cancelled", "expired"])
  .describe("\"pending\" waits for an answer; \"expired\" means its time passed without one.");

const RequestSchema = z
  .object({
    id: z.string().nullable().describe("Request id, or null in a preview."),
    direction: z.enum(["incoming", "outgoing"]).describe("\"incoming\": my partner asked me; \"outgoing\": I asked."),
    status: RequestStatusSchema,
    start: UtcInstantSchema.describe("Start of the (first) call in UTC."),
    durationMinutes: z.number().int().describe("Length in minutes."),
    repeat: RepeatSchema,
    note: z.string().nullable().describe("The asker's message, if any."),
    callId: z.string().nullable().describe("The booked call, once accepted."),
    myLocal: LocalSpanSchema.describe("The (first) call on my clock."),
    partnerLocal: LocalSpanSchema.describe("The (first) call on my partner's clock."),
  })
  .describe("A request for a call between the two partners.");

function statusOf(record: CallRequestRecord, now: number) {
  return record.status === "pending" && Date.parse(record.startsAt) <= now ? ("expired" as const) : record.status;
}

function toRequestOutput(record: CallRequestRecord | (CallTiming & { id: null; note: string | null; requestedByMe: true; status: "pending"; callId: null }), people: People, now: number) {
  const start = Date.parse(record.startsAt);
  const span = { start, end: start + record.durationMin * 60_000 };
  return {
    id: record.id,
    direction: record.requestedByMe ? ("outgoing" as const) : ("incoming" as const),
    status: record.id === null ? ("pending" as const) : statusOf(record as CallRequestRecord, now),
    start: toUtcIso(start),
    durationMinutes: record.durationMin,
    repeat: record.recurrence,
    note: record.note,
    callId: record.callId,
    myLocal: toLocalSpan(span, people.me.timeZone),
    partnerLocal: toLocalSpan(span, people.partner.timeZone),
  };
}

/** Sends one email; returns false (never throws) when it can't. */
async function trySend(ctx: DomainContext, message: MailMessage): Promise<boolean> {
  if (!ctx.mailer) return false;
  try {
    await ctx.mailer.send(message);
    return true;
  } catch {
    return false;
  }
}

const appUrl = (ctx: DomainContext) => ctx.appUrl ?? "https://callmenow.nohred.com";

// ─── requestCall ─────────────────────────────────────────────────────────────

export const requestCall = defineWriteFunction({
  name: "requestCall",
  description:
    "Asks the partner for a call at a given time instead of booking it: they get an email and can accept (which books the call) or decline in the app.",
  input: z.object({
    ...whenInput,
    durationMinutes: DurationSchema.default(30),
    repeat: RepeatSchema.default("none"),
    note: NoteSchema.optional(),
  }),
  output: z.object({
    request: RequestSchema,
    emailed: z.boolean().describe("True when the email to the partner went out (false in a preview)."),
    warnings: z.array(WarningSchema).describe("Things worth knowing; the request is sent anyway."),
  }),
  async handler({ date, time, clock, durationMinutes, repeat, note, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const timing: CallTiming = {
      startsAt: startFrom({ date, time, clock }, people),
      durationMin: durationMinutes,
      recurrence: repeat,
      timeZone: people.me.timeZone,
    };
    const now = ctx.now().toMillis();
    if (Date.parse(timing.startsAt) <= now) throw new DomainError("in_the_past");
    if (Date.parse(timing.startsAt) > now + 366 * DAY) throw new DomainError("invalid_input", "Pick a time within the next year.");
    const warnings = (await insideSharedFreeTime(ctx, timing)) ? [] : (["outside_shared_free_time"] as const);
    const cleanNote = note ? note : null;
    const partner = people.partner.displayName;
    const what = describeCall(timing, people);

    if (dryRun) {
      return {
        request: toRequestOutput({ ...timing, id: null, note: cleanNote, requestedByMe: true, status: "pending", callId: null }, people, now),
        emailed: false,
        warnings: [...warnings],
        applied: false,
        summary: `Would email ${partner} asking for ${what}.${warnings.length ? WARNING_TEXT : ""}`,
      };
    }

    const saved = await requireRequests(ctx).requestCall({ ...timing, note: cleanNote }, ctx.source, {
      date,
      time,
      clock,
      durationMinutes,
      repeat,
      hasNote: cleanNote !== null,
    });
    const mail = callRequestEmail({
      from: { name: saved.recipient.senderName, timeZone: people.me.timeZone },
      to: { name: saved.recipient.name, timeZone: people.partner.timeZone },
      call: timing,
      note: cleanNote,
      appUrl: appUrl(ctx),
    });
    const emailed = await trySend(ctx, { to: saved.recipient.email, ...mail, idempotencyKey: `request-${saved.id}` });
    return {
      request: toRequestOutput(
        { ...timing, id: saved.id, note: cleanNote, status: "pending", requestedByMe: true, callId: null, createdAt: toUtcIso(now), respondedAt: null },
        people,
        now,
      ),
      emailed,
      warnings: [...warnings],
      applied: true,
      summary: `Asked ${partner} for ${what}. ${emailed ? `We emailed ${partner}.` : `${partner} will see it in the app (the email couldn’t be sent).`}`,
    };
  },
});

// ─── respondToCallRequest ────────────────────────────────────────────────────

export const respondToCallRequest = defineWriteFunction({
  name: "respondToCallRequest",
  description:
    "Answers a call request from the partner: \"accept\" books the call (on the asker's clock), \"decline\" turns it down. The asker gets an email either way.",
  input: z.object({
    requestId: z.uuid().describe("Id of the request, from listCallRequests (an incoming, pending one)."),
    response: z.enum(["accept", "decline"]).describe("\"accept\" books the call; \"decline\" turns it down."),
  }),
  output: z.object({
    request: RequestSchema,
    emailed: z.boolean().describe("True when the answer was emailed to the partner (false in a preview)."),
  }),
  async handler({ requestId, response, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const store = requireRequests(ctx);
    const now = ctx.now().toMillis();
    const current = await store.getRequest(requestId);
    if (!current || current.requestedByMe) throw new DomainError("request_not_found");
    if (statusOf(current, now) !== "pending") throw new DomainError("request_closed");
    const partner = people.partner.displayName;
    const what = describeCall(current, people);

    if (dryRun) {
      return {
        request: toRequestOutput(current, people, now),
        emailed: false,
        applied: false,
        summary: response === "accept" ? `Would accept ${partner}’s request and book ${what}.` : `Would decline ${partner}’s request for ${what}.`,
      };
    }

    const result = await store.respond(requestId, response, ctx.source, { requestId, response });
    const accepted = response === "accept";
    const mail = callAnswerEmail({
      from: { name: result.recipient.senderName, timeZone: people.me.timeZone },
      to: { name: result.recipient.name, timeZone: people.partner.timeZone },
      call: current,
      accepted,
      appUrl: appUrl(ctx),
    });
    const emailed = await trySend(ctx, { to: result.recipient.email, ...mail, idempotencyKey: `answer-${requestId}` });
    return {
      request: toRequestOutput({ ...current, status: result.status, callId: result.callId }, people, now),
      emailed,
      applied: true,
      summary: `${accepted ? `Booked ${what}` : `Declined ${partner}’s request for ${what}`}. ${emailed ? `We let ${partner} know.` : `${partner} will see it in the app.`}`,
    };
  },
});

// ─── cancelCallRequest ───────────────────────────────────────────────────────

export const cancelCallRequest = defineWriteFunction({
  name: "cancelCallRequest",
  description: "Withdraws a call request I made that hasn't been answered yet.",
  input: z.object({
    requestId: z.uuid().describe("Id of my pending request, from listCallRequests."),
  }),
  output: z.object({ request: RequestSchema }),
  async handler({ requestId, dryRun }, ctx) {
    const people = await loadPeople(ctx);
    const store = requireRequests(ctx);
    const now = ctx.now().toMillis();
    const current = await store.getRequest(requestId);
    if (!current || !current.requestedByMe || current.status !== "pending") throw new DomainError("request_not_found");
    if (!dryRun) await store.cancel(requestId, ctx.source, { requestId });
    return {
      request: toRequestOutput(dryRun ? current : { ...current, status: "cancelled" }, people, now),
      applied: !dryRun,
      summary: `${dryRun ? "Would withdraw" : "Withdrew"} your request for ${describeCall(current, people)}.`,
    };
  },
});

// ─── listCallRequests ────────────────────────────────────────────────────────

export const listCallRequests = defineReadFunction({
  name: "listCallRequests",
  description:
    "Lists recent call requests between the partners (asked by me or by my partner) whose time hasn't long passed, on both clocks, newest time last.",
  input: z.object({}),
  output: z.object({
    requests: z.array(RequestSchema).describe("Requests from yesterday on, sorted by start."),
  }),
  async handler(_input, ctx) {
    const people = await loadPeople(ctx);
    const now = ctx.now().toMillis();
    const records = await requireRequests(ctx).listRequests(toUtcIso(now - DAY));
    const requests = records
      .filter((r) => r.status !== "cancelled")
      .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
      .map((r) => toRequestOutput(r, people, now));
    const waiting = requests.filter((r) => r.direction === "incoming" && r.status === "pending").length;
    return {
      requests,
      summary:
        requests.length === 0
          ? "No call requests."
          : `${requests.length} ${requests.length === 1 ? "request" : "requests"}; ${waiting} waiting for your answer.${
              waiting ? ` The first is for ${DateTime.fromISO(requests.find((r) => r.direction === "incoming" && r.status === "pending")!.start).setZone(people.me.timeZone).toFormat("ccc d LLL 'at' HH:mm")} your time.` : ""
            }`,
    };
  },
});
