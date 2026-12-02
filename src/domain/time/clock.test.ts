import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { describeTimeDifference, minutesAhead, readClock } from "./clock";
import { nextClockChange } from "./clock-changes";

const MX = "America/Mexico_City";
const NL = "Europe/Amsterdam";
const at = (iso: string) => DateTime.fromISO(iso, { zone: "utc" }).toMillis();

describe("minutesAhead across the Amsterdam DST switches (2027)", () => {
  it("is 7 h in winter and 8 h in summer", () => {
    expect(minutesAhead(at("2027-01-15T12:00:00Z"), MX, NL)).toBe(420);
    expect(minutesAhead(at("2027-07-15T12:00:00Z"), MX, NL)).toBe(480);
    expect(minutesAhead(at("2027-07-15T12:00:00Z"), NL, MX)).toBe(-480);
  });

  it("flips at 01:00 UTC on 28 March (spring forward) and 31 October (fall back)", () => {
    expect(minutesAhead(at("2027-03-28T00:59:00Z"), MX, NL)).toBe(420);
    expect(minutesAhead(at("2027-03-28T01:00:00Z"), MX, NL)).toBe(480);
    expect(minutesAhead(at("2027-10-31T00:59:00Z"), MX, NL)).toBe(480);
    expect(minutesAhead(at("2027-10-31T01:00:00Z"), MX, NL)).toBe(420);
  });
});

describe("readClock", () => {
  it("shows a Monday evening in Mexico as Tuesday morning in Amsterdam", () => {
    const instant = at("2027-01-12T03:30:00Z");
    expect(readClock(instant, MX)).toEqual({ timeZone: MX, time: "21:30", weekday: "monday", date: "2027-01-11" });
    expect(readClock(instant, NL)).toEqual({ timeZone: NL, time: "04:30", weekday: "tuesday", date: "2027-01-12" });
  });

  it("reads the repeated hour on the fall-back night as two distinct instants", () => {
    expect(readClock(at("2027-10-31T00:30:00Z"), NL).time).toBe("02:30");
    expect(readClock(at("2027-10-31T01:30:00Z"), NL).time).toBe("02:30");
  });
});

describe("describeTimeDifference", () => {
  it("writes plain English", () => {
    expect(describeTimeDifference(420)).toBe("7 hours ahead of you");
    expect(describeTimeDifference(-60)).toBe("1 hour behind you");
    expect(describeTimeDifference(330)).toBe("5 hours 30 minutes ahead of you");
    expect(describeTimeDifference(-30)).toBe("30 minutes behind you");
    expect(describeTimeDifference(0)).toBe("on the same time as you");
  });
});

describe("nextClockChange", () => {
  const MXC = "America/Mexico_City";
  const AMS = "Europe/Amsterdam";

  it("finds Amsterdam's spring change and the gap growing from 7 to 8 hours", () => {
    const change = nextClockChange(MXC, AMS, Date.parse("2027-01-15T00:00:00Z"));
    expect(change).toMatchObject({ zone: AMS, at: Date.parse("2027-03-28T01:00:00Z"), gapBefore: 420, gapAfter: 480 });
  });

  it("and the autumn change back to 7 hours", () => {
    const change = nextClockChange(MXC, AMS, Date.parse("2027-04-01T00:00:00Z"));
    expect(change).toMatchObject({ zone: AMS, at: Date.parse("2027-10-31T01:00:00Z"), gapBefore: 480, gapAfter: 420 });
  });

  it("is null when neither zone changes clocks (Mexico City has no DST)", () => {
    expect(nextClockChange(MXC, "Asia/Tokyo", Date.parse("2027-01-15T00:00:00Z"))).toBeNull();
  });
});
