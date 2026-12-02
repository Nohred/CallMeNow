import { DateTime } from "luxon";
import { beforeEach, describe, expect, it } from "vitest";
import type { AccountRecord, AccountStore } from "../account/store";
import { FakeAvailabilityStore } from "../availability/fake-store";
import { rulesToStored } from "../availability/grid";
import { createContext } from "../context";
import { runDomainFunction } from "../run";
import { MX, NL, everyDay } from "../time/test-helpers";
import { FakeCallStore } from "./fake-store";
import { cancelCall, listUpcomingCalls, rescheduleCall, scheduleCall } from "./functions";
import { buildCalendar, buildVTimezone, foldLine, offsetTransitions, validateIcs, type IcsCall } from "./ics";
import { callOccurrences } from "./occurrences";

const iso = (ms: number) => DateTime.fromMillis(ms, { zone: "utc" }).toISO({ suppressMilliseconds: true });
const local = (ms: number, zone: string) => DateTime.fromMillis(ms, { zone }).toFormat("ccc yyyy-MM-dd HH:mm");

describe("weekly calls keep the booker's local time (DST)", () => {
  const window = { start: Date.parse("2027-03-15T00:00:00Z"), end: Date.parse("2027-04-06T00:00:00Z") };

  it("booked in Amsterdam: 20:00 there every week; Mexico City shifts from 13:00 to 12:00 after 28 Mar 2027", () => {
    const call = { startsAt: "2027-03-21T19:00:00Z", durationMin: 30, recurrence: "weekly" as const, timeZone: NL };
    const got = callOccurrences(call, window);
    expect(got.map((o) => local(o.start, NL))).toEqual(["Sun 2027-03-21 20:00", "Sun 2027-03-28 20:00", "Sun 2027-04-04 20:00"]);
    expect(got.map((o) => local(o.start, MX))).toEqual(["Sun 2027-03-21 13:00", "Sun 2027-03-28 12:00", "Sun 2027-04-04 12:00"]);
  });

  it("booked in Mexico City: 13:00 there every week; Amsterdam shifts from 20:00 to 21:00", () => {
    const call = { startsAt: "2027-03-21T19:00:00Z", durationMin: 30, recurrence: "weekly" as const, timeZone: MX };
    const got = callOccurrences(call, window);
    expect(got.map((o) => local(o.start, MX))).toEqual(["Sun 2027-03-21 13:00", "Sun 2027-03-28 13:00", "Sun 2027-04-04 13:00"]);
    expect(got.map((o) => local(o.start, NL))).toEqual(["Sun 2027-03-21 20:00", "Sun 2027-03-28 21:00", "Sun 2027-04-04 21:00"]);
  });

  it("autumn: Amsterdam-booked 20:00 call moves from 12:00 to 13:00 in Mexico City after 31 Oct 2027", () => {
    const call = { startsAt: "2027-10-24T18:00:00Z", durationMin: 60, recurrence: "weekly" as const, timeZone: NL };
    const got = callOccurrences(call, { start: Date.parse("2027-10-20T00:00:00Z"), end: Date.parse("2027-11-02T00:00:00Z") });
    expect(got.map((o) => `${local(o.start, NL)} / ${local(o.start, MX)}`)).toEqual([
      "Sun 2027-10-24 20:00 / Sun 2027-10-24 12:00",
      "Sun 2027-10-31 20:00 / Sun 2027-10-31 13:00",
    ]);
  });

  it("a weekly call inside the spring-forward gap moves forward by the gap; fall-back takes the first 02:30", () => {
    const gap = { startsAt: "2027-03-21T01:30:00Z", durationMin: 15, recurrence: "weekly" as const, timeZone: NL }; // 02:30 local
    const [, onChange] = callOccurrences(gap, window);
    expect(local(onChange!.start, NL)).toBe("Sun 2027-03-28 03:30");
    const back = { startsAt: "2027-10-24T00:30:00Z", durationMin: 15, recurrence: "weekly" as const, timeZone: NL }; // 02:30 CEST
    const [, changeDay] = callOccurrences(back, { start: Date.parse("2027-10-23T00:00:00Z"), end: Date.parse("2027-11-01T00:00:00Z") });
    expect(iso(changeDay!.start)).toBe("2027-10-31T00:30:00Z"); // first 02:30, still CEST
  });

  it("one-time calls are a single instant", () => {
    const call = { startsAt: "2027-03-28T19:00:00Z", durationMin: 45, recurrence: "none" as const, timeZone: NL };
    expect(callOccurrences(call, window)).toEqual([{ start: Date.parse(call.startsAt), end: Date.parse(call.startsAt) + 45 * 60_000 }]);
    expect(callOccurrences(call, { start: window.end, end: window.end + 1 })).toEqual([]);
  });
});

// ─── Domain functions ────────────────────────────────────────────────────────

class Accounts implements Partial<AccountStore> {
  constructor(public account: AccountRecord) {}
  async getAccount() {
    return structuredClone(this.account);
  }
}

let calls: FakeCallStore;
let availability: FakeAvailabilityStore;
const NOW = DateTime.fromISO("2027-03-20T12:00:00Z");
const ctx = () =>
  createContext({
    userId: "u-ben",
    now: () => NOW,
    calls,
    availability,
    accounts: new Accounts({
      me: { displayName: "Ben", timeZone: NL },
      partner: { displayName: "Ana", timeZone: MX },
      couple: { name: null },
      pendingInviteExpiresAt: null,
    }) as unknown as AccountStore,
  });

beforeEach(() => {
  calls = new FakeCallStore();
  // Ben (NL) free 18:00–23:00; Ana (MX) free 09:00–17:00 → shared 18:00–23:00 NL in winter (11:00–16:00 MX).
  availability = new FakeAvailabilityStore(
    { displayName: "Ben", timeZone: NL, rules: rulesToStored([...everyDay("18:00", "23:00", "free")], false), overrides: [] },
    { displayName: "Ana", timeZone: MX, rules: rulesToStored([...everyDay("09:00", "17:00", "free")], false), overrides: [] },
  );
});

describe("scheduleCall", () => {
  it("previews, then books a weekly call and logs it", async () => {
    const input = { date: "2027-03-21", time: "20:00", repeat: "weekly", durationMinutes: 30 };
    const preview = await runDomainFunction(scheduleCall, { ...input, dryRun: true }, ctx());
    expect(preview.applied).toBe(false);
    expect(preview.warnings).toEqual([]);
    expect(preview.call.id).toBeNull();
    expect(preview.summary).toBe(
      "Would book a weekly call on Sundays at 20:00 your time (13:00 for Ana), starting Sun 21 Mar, 30 min. The time for Ana moves by an hour when the clocks change.",
    );
    expect(calls.calls).toEqual([]);

    const booked = await runDomainFunction(scheduleCall, input, ctx());
    expect(booked.applied).toBe(true);
    expect(calls.calls[0]).toMatchObject({ startsAt: "2027-03-21T19:00:00Z", recurrence: "weekly", timeZone: NL, durationMin: 30 });
    expect(calls.log[0]).toMatchObject({ action: "scheduleCall", source: "ui" });
    expect(booked.call.partnerLocal).toMatchObject({ startTime: "13:00", timeZone: MX });
  });

  it("can take the time on the partner's clock", async () => {
    const result = await runDomainFunction(scheduleCall, { date: "2027-03-22", time: "12:00", clock: "partner", dryRun: true }, ctx());
    expect(result.call.start).toBe("2027-03-22T18:00:00Z");
    expect(result.call.myLocal.startTime).toBe("19:00");
  });

  it("warns, but still books, outside shared free time", async () => {
    const result = await runDomainFunction(scheduleCall, { date: "2027-03-22", time: "09:00" }, ctx());
    expect(result.warnings).toEqual(["outside_shared_free_time"]);
    expect(result.applied).toBe(true);
    expect(result.summary).toMatch(/Heads-up: that’s outside the time you’re both free\.$/);
  });

  it("checks every weekly occurrence in the next two weeks, across the clock change", async () => {
    // 22:00 NL is 15:00 MX before 28 Mar and 14:00 MX after: inside shared time both weeks.
    const ok = await runDomainFunction(scheduleCall, { date: "2027-03-21", time: "22:00", repeat: "weekly", dryRun: true }, ctx());
    expect(ok.warnings).toEqual([]);
    // 17:30 NL is before Ben's free time.
    const bad = await runDomainFunction(scheduleCall, { date: "2027-03-21", time: "17:30", repeat: "weekly", dryRun: true }, ctx());
    expect(bad.warnings).toEqual(["outside_shared_free_time"]);
  });

  it("rejects times in the past and durations other than 15/30/45/60", async () => {
    await expect(runDomainFunction(scheduleCall, { date: "2027-03-19", time: "20:00" }, ctx())).rejects.toMatchObject({
      code: "in_the_past",
    });
    await expect(runDomainFunction(scheduleCall, { date: "2027-03-22", time: "20:00", durationMinutes: 20 }, ctx())).rejects.toThrow(
      /Invalid input/,
    );
  });
});

describe("rescheduleCall, cancelCall, listUpcomingCalls", () => {
  it("moves a call, then cancels it; the list follows", async () => {
    const booked = await runDomainFunction(scheduleCall, { date: "2027-03-21", time: "20:00", repeat: "weekly" }, ctx());
    const id = booked.call.id!;

    let list = await runDomainFunction(listUpcomingCalls, { days: 14 }, ctx());
    expect(list.occurrences.map((o) => `${o.myLocal.date} ${o.myLocal.startTime} / ${o.partnerLocal.startTime}`)).toEqual([
      "2027-03-21 20:00 / 13:00",
      "2027-03-28 20:00 / 12:00",
    ]);
    expect(list.summary).toBe("2 calls in the next 14 days; the next is Sun 21 Mar at 20:00 your time.");

    const preview = await runDomainFunction(rescheduleCall, { callId: id, date: "2027-03-22", time: "21:00", dryRun: true }, ctx());
    expect(preview.applied).toBe(false);
    expect(calls.calls[0]!.startsAt).toBe("2027-03-21T19:00:00Z");
    await runDomainFunction(rescheduleCall, { callId: id, date: "2027-03-22", time: "21:00", repeat: "none", durationMinutes: 60 }, ctx());
    expect(calls.calls[0]).toMatchObject({ startsAt: "2027-03-22T20:00:00Z", recurrence: "none", durationMin: 60 });

    const cancel = await runDomainFunction(cancelCall, { callId: id, dryRun: true }, ctx());
    expect(cancel.summary).toMatch(/^Would cancel a call on Mon 22 Mar at 21:00 your time/);
    await runDomainFunction(cancelCall, { callId: id }, ctx());
    list = await runDomainFunction(listUpcomingCalls, {}, ctx());
    expect(list.occurrences).toEqual([]);
    expect(calls.log.map((l) => l.action)).toEqual(["scheduleCall", "rescheduleCall", "cancelCall"]);

    await expect(runDomainFunction(cancelCall, { callId: id }, ctx())).rejects.toMatchObject({ code: "call_not_found" });
  });
});

// ─── .ics ────────────────────────────────────────────────────────────────────

const baseCall: IcsCall = {
  id: "c0ffee00-0000-4000-8000-000000000001",
  startsAt: "2027-03-21T19:00:00Z",
  durationMin: 30,
  recurrence: "none",
  timeZone: NL,
  status: "scheduled",
  createdAt: "2027-03-01T10:00:00Z",
  updatedAt: "2027-03-01T10:00:00Z",
};
const NOW_MS = Date.parse("2027-03-02T08:00:00Z");

describe("ics", () => {
  it("writes a one-time call in UTC with a 15-minute alarm", () => {
    const text = buildCalendar([{ call: baseCall, options: { summary: "Call with Ana, Ben; and you", now: NOW_MS } }]);
    expect(validateIcs(text)).toEqual([]);
    expect(text).toContain("DTSTART:20270321T190000Z\r\n");
    expect(text).toContain("DURATION:PT30M\r\n");
    expect(text).toContain("SUMMARY:Call with Ana\\, Ben\\; and you\r\n");
    expect(text).toContain("TRIGGER:-PT15M\r\n");
    expect(text).toContain("UID:c0ffee00-0000-4000-8000-000000000001@callmenow\r\n");
    expect(text).not.toContain("RRULE");
    expect(text).not.toContain("VTIMEZONE");
  });

  it("writes a weekly call on the booker's clock with RRULE and VTIMEZONE", () => {
    const text = buildCalendar([{ call: { ...baseCall, recurrence: "weekly" }, options: { summary: "Call", now: NOW_MS } }]);
    expect(validateIcs(text)).toEqual([]);
    expect(text).toContain("DTSTART;TZID=Europe/Amsterdam:20270321T200000\r\n");
    expect(text).toContain("RRULE:FREQ=WEEKLY\r\n");
    expect(text).toContain("BEGIN:VTIMEZONE\r\nTZID:Europe/Amsterdam\r\n");
    // 28 Mar 2027: 02:00 local (+0100) → +0200.
    expect(text).toContain("BEGIN:DAYLIGHT\r\nDTSTART:20270328T020000\r\nTZOFFSETFROM:+0100\r\nTZOFFSETTO:+0200\r\nEND:DAYLIGHT");
    // 31 Oct 2027: 03:00 local (+0200) → +0100.
    expect(text).toContain("BEGIN:STANDARD\r\nDTSTART:20271031T030000\r\nTZOFFSETFROM:+0200\r\nTZOFFSETTO:+0100\r\nEND:STANDARD");
  });

  it("Mexico City has no clock changes since 2022", () => {
    expect(offsetTransitions(MX, Date.parse("2027-01-01T00:00:00Z"), Date.parse("2030-01-01T00:00:00Z"))).toEqual([]);
    const tz = buildVTimezone(MX, Date.parse("2027-03-21T19:00:00Z"));
    expect(tz).toContain("TZOFFSETTO:-0600");
    expect(tz.filter((l) => l === "BEGIN:DAYLIGHT")).toEqual([]);
  });

  it("marks cancelled calls and drops their alarm", () => {
    const text = buildCalendar([{ call: { ...baseCall, status: "cancelled", updatedAt: "2027-03-01T10:05:00Z" }, options: { summary: "Call" } }]);
    expect(text).toContain("STATUS:CANCELLED");
    expect(text).toContain("SEQUENCE:300");
    expect(text).not.toContain("VALARM");
  });

  it("never lets a value start a new line (CR/LF injection)", () => {
    const evil = "Ana\r\nATTENDEE:mailto:x@example.com\rBEGIN:VALARM\u0007";
    const text = buildCalendar([{ call: baseCall, options: { summary: evil, now: NOW_MS } }]);
    expect(validateIcs(text)).toEqual([]);
    expect(text).not.toMatch(/\r\nATTENDEE/);
    expect(text).toContain("SUMMARY:Ana\\nATTENDEE:mailto:x@example.com\\nBEGIN:VALARM\r\n");
  });

  it("folds long lines at 75 octets, multibyte-safe", () => {
    const line = `DESCRIPTION:${"é".repeat(80)}`;
    const folded = foldLine(line);
    for (const part of folded.split("\r\n")) expect(new TextEncoder().encode(part).length).toBeLessThanOrEqual(75);
    expect(folded.replace(/\r\n /g, "")).toBe(line);
  });

  it("the validator catches broken files", () => {
    expect(validateIcs("BEGIN:VCALENDAR\nEND:VCALENDAR\n")).toContain("bare LF line ending");
    expect(validateIcs("BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:x\r\nBEGIN:VEVENT\r\nUID:1\r\nEND:VCALENDAR\r\n")).toEqual(
      expect.arrayContaining(["unbalanced END:VCALENDAR"]),
    );
  });
});
