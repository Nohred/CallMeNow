import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { runDomainFunction } from "../run";
import { expandWeeklyAvailability } from "./expand";
import { MX, NL, ctx, everyDay, hours, person } from "./test-helpers";

const expand = (input: unknown) => runDomainFunction(expandWeeklyAvailability, input, ctx);
const ms = (iso: string) => DateTime.fromISO(iso).toMillis();
const lengthHours = (i: { start: string; end: string }) => hours(ms(i.end) - ms(i.start));

describe("time zone data", () => {
  it("America/Mexico_City has no DST: UTC−6 all through 2027", () => {
    for (let month = 1; month <= 12; month++) {
      expect(DateTime.fromObject({ year: 2027, month, day: 15 }, { zone: MX }).offset).toBe(-360);
    }
  });

  it("Europe/Amsterdam switches on 2027-03-28 and 2027-10-31", () => {
    const offset = (date: string) => DateTime.fromISO(`${date}T12:00`, { zone: NL }).offset;
    expect(offset("2027-03-27")).toBe(60);
    expect(offset("2027-03-28")).toBe(120);
    expect(offset("2027-10-30")).toBe(120);
    expect(offset("2027-10-31")).toBe(60);
  });
});

describe("expandWeeklyAvailability", () => {
  it("keeps a sleep block crossing midnight as one continuous interval", async () => {
    const result = await expand({
      schedule: person(MX, everyDay("23:00", "07:00", "sleep")),
      fromDate: "2027-01-04", // Monday
      days: 2,
    });

    const night = result.intervals.find((i) => i.local.date === "2027-01-04" && i.local.startTime === "23:00");
    expect(night).toMatchObject({
      start: "2027-01-05T05:00:00Z",
      end: "2027-01-05T13:00:00Z",
      status: "sleep",
      local: { weekday: "monday", startTime: "23:00", endDate: "2027-01-05", endTime: "07:00" },
    });
    // Window edges are clipped to the requested local days.
    expect(result.intervals[0]).toMatchObject({ start: "2027-01-04T06:00:00Z", end: "2027-01-04T13:00:00Z" });
    expect(result.intervals.at(-1)).toMatchObject({
      start: "2027-01-06T05:00:00Z",
      end: "2027-01-06T06:00:00Z",
      local: { date: "2027-01-05", startTime: "23:00", endDate: "2027-01-05", endTime: "24:00" },
    });
  });

  it("a rule ending after midnight lands on the next weekday", async () => {
    const result = await expand({
      schedule: person(MX, [{ weekday: "sunday", start: "22:00", end: "02:00", status: "busy" }]),
      fromDate: "2027-01-04", // Monday
      days: 1,
    });
    expect(result.intervals).toHaveLength(1);
    expect(result.intervals[0]?.local).toMatchObject({ weekday: "monday", startTime: "00:00", endTime: "02:00" });
  });

  it("merges adjacent blocks with the same status", async () => {
    const result = await expand({
      schedule: person(MX, [
        { weekday: "monday", start: "09:00", end: "12:00", status: "free" },
        { weekday: "monday", start: "12:00", end: "14:00", status: "free" },
      ]),
      fromDate: "2027-01-04",
      days: 1,
    });
    expect(result.intervals).toHaveLength(1);
    expect(result.intervals[0]?.local).toMatchObject({ startTime: "09:00", endTime: "14:00" });
  });

  it("an exception paints over only its own span", async () => {
    const result = await expand({
      schedule: person(MX, everyDay("09:00", "18:00", "free"), [
        { date: "2027-01-06", start: "12:00", end: "15:00", status: "busy", note: "Exam" },
      ]),
      fromDate: "2027-01-06",
      days: 1,
    });
    expect(result.intervals.map((i) => [i.status, i.local.startTime, i.local.endTime])).toEqual([
      ["free", "09:00", "12:00"],
      ["busy", "12:00", "15:00"],
      ["free", "15:00", "18:00"],
    ]);
  });

  it("an exception crossing midnight also covers the next day", async () => {
    const result = await expand({
      schedule: person(MX, everyDay("00:00", "24:00", "free"), [
        { date: "2027-01-06", start: "22:00", end: "03:00", status: "busy" },
      ]),
      fromDate: "2027-01-07",
      days: 1,
    });
    expect(result.intervals.map((i) => [i.status, i.local.startTime, i.local.endTime])).toEqual([
      ["busy", "00:00", "03:00"],
      ["free", "03:00", "24:00"],
    ]);
  });

  it("writes a readable summary", async () => {
    const result = await expand({
      schedule: person(NL, everyDay("09:00", "17:00", "busy")),
      fromDate: "2027-01-04",
      days: 1,
    });
    expect(result.summary).toBe(
      "1 day from 2027-01-04 (Europe/Amsterdam): 0 min free, 8 h busy, 0 min asleep, 16 h unmarked.",
    );
  });

  describe("Europe/Amsterdam spring forward (2027-03-28, 02:00 → 03:00)", () => {
    it("01:00–04:00 lasts only 2 real hours", async () => {
      const result = await expand({
        schedule: person(NL, [{ weekday: "sunday", start: "01:00", end: "04:00", status: "busy" }]),
        fromDate: "2027-03-28",
        days: 1,
      });
      expect(result.intervals).toHaveLength(1);
      expect(result.intervals[0]).toMatchObject({ start: "2027-03-28T00:00:00Z", end: "2027-03-28T02:00:00Z" });
    });

    it("a block inside the missing hour produces nothing", async () => {
      const result = await expand({
        schedule: person(NL, [{ weekday: "sunday", start: "02:00", end: "03:00", status: "free" }]),
        fromDate: "2027-03-28",
        days: 1,
      });
      expect(result.intervals).toEqual([]);
    });

    it("the night of the switch is one hour shorter", async () => {
      const result = await expand({
        schedule: person(NL, everyDay("23:00", "07:00", "sleep")),
        fromDate: "2027-03-27",
        days: 2,
      });
      const night = result.intervals.find((i) => i.local.date === "2027-03-27" && i.local.startTime === "23:00");
      expect(night).toMatchObject({ start: "2027-03-27T22:00:00Z", end: "2027-03-28T05:00:00Z" });
      expect(lengthHours(night!)).toBe(7);
    });
  });

  describe("Europe/Amsterdam fall back (2027-10-31, 03:00 → 02:00)", () => {
    it("00:00–06:00 lasts 7 real hours", async () => {
      const result = await expand({
        schedule: person(NL, [{ weekday: "sunday", start: "00:00", end: "06:00", status: "busy" }]),
        fromDate: "2027-10-31",
        days: 1,
      });
      expect(result.intervals[0]).toMatchObject({ start: "2027-10-30T22:00:00Z", end: "2027-10-31T05:00:00Z" });
      expect(lengthHours(result.intervals[0]!)).toBe(7);
    });

    it("the repeated hour 02:00–03:00 starts at its first occurrence and spans both", async () => {
      const result = await expand({
        schedule: person(NL, [{ weekday: "sunday", start: "02:00", end: "03:00", status: "busy" }]),
        fromDate: "2027-10-31",
        days: 1,
      });
      expect(result.intervals).toHaveLength(1);
      expect(result.intervals[0]).toMatchObject({ start: "2027-10-31T00:00:00Z", end: "2027-10-31T02:00:00Z" });
    });

    it("the night of the switch is one hour longer", async () => {
      const result = await expand({
        schedule: person(NL, everyDay("23:00", "07:00", "sleep")),
        fromDate: "2027-10-30",
        days: 2,
      });
      const night = result.intervals.find((i) => i.local.date === "2027-10-30" && i.local.startTime === "23:00");
      expect(lengthHours(night!)).toBe(9);
    });

    it("a whole local day is 25 hours long", async () => {
      const result = await expand({
        schedule: person(NL, everyDay("00:00", "24:00", "free")),
        fromDate: "2027-10-31",
        days: 1,
      });
      expect(result.intervals).toHaveLength(1);
      expect(lengthHours(result.intervals[0]!)).toBe(25);
      expect(result.intervals[0]?.local).toMatchObject({ date: "2027-10-31", endDate: "2027-10-31", endTime: "24:00" });
    });
  });
});
