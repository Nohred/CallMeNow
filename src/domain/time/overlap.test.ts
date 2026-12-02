import { describe, expect, it } from "vitest";
import { runDomainFunction } from "../run";
import { findCommonFreeSlots } from "./overlap";
import { MX, NL, ctx, everyDay, person } from "./test-helpers";

const find = (input: unknown) => runDomainFunction(findCommonFreeSlots, input, ctx);
const alwaysFree = everyDay("00:00", "24:00", "free");

describe("findCommonFreeSlots", () => {
  it("a Monday evening in Mexico is Tuesday night in the Netherlands", async () => {
    const result = await find({
      viewer: person(MX, [{ weekday: "monday", start: "18:00", end: "20:00", status: "free" }]),
      partner: person(NL, [{ weekday: "tuesday", start: "01:00", end: "03:00", status: "free" }]),
      fromDate: "2027-01-04", // Monday, winter: NL = MX + 7 h
      days: 7,
    });

    expect(result.slots).toHaveLength(1);
    expect(result.slots[0]).toEqual({
      start: "2027-01-05T00:00:00Z",
      end: "2027-01-05T02:00:00Z",
      durationMinutes: 120,
      viewerLocal: {
        timeZone: MX,
        date: "2027-01-04",
        weekday: "monday",
        startTime: "18:00",
        endDate: "2027-01-04",
        endTime: "20:00",
      },
      partnerLocal: {
        timeZone: NL,
        date: "2027-01-05",
        weekday: "tuesday",
        startTime: "01:00",
        endDate: "2027-01-05",
        endTime: "03:00",
      },
    });
    expect(result.summary).toBe("Found 1 shared free slot between 2027-01-04 and 2027-01-10 (2 h in total).");
  });

  it("is symmetric: the same slot seen from the Netherlands", async () => {
    const result = await find({
      viewer: person(NL, [{ weekday: "tuesday", start: "01:00", end: "03:00", status: "free" }]),
      partner: person(MX, [{ weekday: "monday", start: "18:00", end: "20:00", status: "free" }]),
      fromDate: "2027-01-05",
      days: 1,
    });
    expect(result.slots.map((s) => [s.start, s.viewerLocal.weekday, s.partnerLocal.weekday])).toEqual([
      ["2027-01-05T00:00:00Z", "tuesday", "monday"],
    ]);
  });

  it("a slot can cross midnight on the partner's clock", async () => {
    const result = await find({
      viewer: person(MX, [{ weekday: "monday", start: "16:00", end: "18:00", status: "free" }]),
      partner: person(NL, alwaysFree),
      fromDate: "2027-01-04",
      days: 1,
    });
    expect(result.slots[0]?.partnerLocal).toMatchObject({
      date: "2027-01-04",
      weekday: "monday",
      startTime: "23:00",
      endDate: "2027-01-05",
      endTime: "01:00",
    });
  });

  it.each([
    // The table in SPEC.md ("Modelo de zonas horarias").
    { mx: "07:00", winter: "14:00", summer: "15:00", summerNextDay: false },
    { mx: "13:00", winter: "20:00", summer: "21:00", summerNextDay: false },
    { mx: "16:00", winter: "23:00", summer: "00:00", summerNextDay: true },
  ])("MX $mx is NL $winter in winter and $summer in summer", async ({ mx, winter, summer, summerNextDay }) => {
    const viewer = person(MX, [{ weekday: "monday", start: mx, end: `${String(Number(mx.slice(0, 2)) + 1).padStart(2, "0")}:00`, status: "free" }]);
    const partner = person(NL, alwaysFree);

    const inWinter = await find({ viewer, partner, fromDate: "2027-01-04", days: 1 });
    expect(inWinter.slots[0]?.partnerLocal.startTime).toBe(winter);

    const inSummer = await find({ viewer, partner, fromDate: "2027-07-05", days: 1 });
    expect(inSummer.slots[0]?.partnerLocal.startTime).toBe(summer);
    expect(inSummer.slots[0]?.partnerLocal.date).toBe(summerNextDay ? "2027-07-06" : "2027-07-05");
  });

  it("follows the spring-forward weekend: MX 13:00 is NL 20:00 on Saturday, 21:00 from Sunday", async () => {
    const result = await find({
      viewer: person(MX, everyDay("13:00", "14:00", "free")),
      partner: person(NL, alwaysFree),
      fromDate: "2027-03-27",
      days: 3,
    });
    expect(result.slots.map((s) => [s.viewerLocal.date, s.viewerLocal.startTime, s.partnerLocal.startTime])).toEqual([
      ["2027-03-27", "13:00", "20:00"],
      ["2027-03-28", "13:00", "21:00"],
      ["2027-03-29", "13:00", "21:00"],
    ]);
  });

  it("follows the fall-back weekend: MX 13:00 is NL 21:00 on Oct 30, 20:00 from Oct 31", async () => {
    const result = await find({
      viewer: person(MX, everyDay("13:00", "14:00", "free")),
      partner: person(NL, alwaysFree),
      fromDate: "2027-10-30",
      days: 3,
    });
    expect(result.slots.map((s) => [s.viewerLocal.date, s.partnerLocal.startTime])).toEqual([
      ["2027-10-30", "21:00"],
      ["2027-10-31", "20:00"],
      ["2027-11-01", "20:00"],
    ]);
  });

  it("an NL evening slot shifts on the MX clock across the DST switch", async () => {
    // Partner is free 20:00–22:00 every evening in Amsterdam; viewer always free.
    const result = await find({
      viewer: person(MX, alwaysFree),
      partner: person(NL, everyDay("20:00", "22:00", "free")),
      fromDate: "2027-03-27",
      days: 2,
    });
    expect(result.slots.map((s) => s.viewerLocal.startTime)).toEqual(["13:00", "12:00"]);
  });

  it("drops slots shorter than minDurationMinutes", async () => {
    const viewer = person(MX, [{ weekday: "monday", start: "09:00", end: "09:20", status: "free" }]);
    const partner = person(NL, alwaysFree);

    const strict = await find({ viewer, partner, fromDate: "2027-01-04", days: 1 });
    expect(strict.slots).toEqual([]);
    expect(strict.summary).toBe("No shared free time of at least 30 min on 2027-01-04.");

    const relaxed = await find({ viewer, partner, fromDate: "2027-01-04", days: 1, minDurationMinutes: 15 });
    expect(relaxed.slots).toHaveLength(1);
  });

  it("treats sleep, busy and unmarked time as not free", async () => {
    const result = await find({
      viewer: person(MX, [
        { weekday: "monday", start: "07:00", end: "09:00", status: "busy" },
        { weekday: "monday", start: "09:00", end: "10:00", status: "free" },
        { weekday: "monday", start: "23:00", end: "07:00", status: "sleep" },
      ]),
      partner: person(NL, alwaysFree),
      fromDate: "2027-01-04",
      days: 1,
    });
    expect(result.slots.map((s) => [s.viewerLocal.startTime, s.viewerLocal.endTime])).toEqual([["09:00", "10:00"]]);
  });

  it("applies defaults: 14 days, 30 minutes", async () => {
    const result = await find({
      viewer: person(MX, everyDay("13:00", "14:00", "free")),
      partner: person(NL, alwaysFree),
      fromDate: "2027-01-04",
    });
    expect(result.slots).toHaveLength(14);
    expect(result.summary).toBe("Found 14 shared free slots between 2027-01-04 and 2027-01-17 (14 h in total).");
  });
});
