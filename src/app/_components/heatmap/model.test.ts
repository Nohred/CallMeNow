import { DateTime } from "luxon";
import { describe, expect, it } from "vitest";
import { expandScheduleToUtc, localDaysWindow } from "@/domain/time/expand";
import type { PersonSchedule } from "@/domain/schemas";
import { sampleMexico, sampleNetherlands } from "./fixtures";
import { addDays, buildHeatmapWeek, formatSlot, mondayOf, otherClockHours, pickHighlight, todayOn, windowLabel, type StatusInterval } from "./model";

const MX = "America/Mexico_City";
const NL = "Europe/Amsterdam";

/** Domain output for a person over the week (padded a day on each side), as the heatmap receives it. */
function intervalsFor(person: PersonSchedule, weekStart: string): StatusInterval[] {
  const window = localDaysWindow(addDays(weekStart, -1), 9, person.timeZone);
  return expandScheduleToUtc(person, window).map((i) => ({ start: i.start, end: i.end, status: i.label }));
}

function week(weekStart: string, zone: string) {
  return buildHeatmapWeek({
    weekStart,
    zone,
    viewer: intervalsFor(sampleMexico, weekStart),
    partner: intervalsFor(sampleNetherlands, weekStart),
  });
}

const at = (date: string, time: string, zone: string) => DateTime.fromISO(`${date}T${time}`, { zone }).toMillis();

describe("buildHeatmapWeek", () => {
  it("buckets a winter week into 7 × 24 hours on the viewer's clock", () => {
    const days = week("2027-01-11", MX);
    expect(days).toHaveLength(7);
    expect(days.every((d) => d.cells.length === 24)).toBe(true);
    expect(days[0]!.weekday).toBe("monday");

    const monday = days[0]!.cells;
    // 07:00–08:00 in Mexico is 14:00–15:00 in the Netherlands (+7 in winter): both free.
    expect(monday[7]!).toMatchObject({ state: "both", partial: false, best: true, viewer: "free", partner: "free" });
    // 03:00 in Mexico: both asleep.
    expect(monday[3]!.state).toBe("asleep");
    // 10:00 in Mexico: Mexico busy, the Netherlands free → only one free.
    expect(monday[10]!).toMatchObject({ state: "one", viewer: "busy", partner: "free" });
    // 14:00–15:00 in Mexico: free only until 14:30 → both free for part of the hour.
    expect(monday[14]!).toMatchObject({ state: "both", partial: true, best: false });
  });

  it("shows booked calls over everything else", () => {
    const weekStart = "2027-01-11";
    const call = { start: at("2027-01-12", "07:00", MX), end: at("2027-01-12", "08:00", MX) };
    const days = buildHeatmapWeek({
      weekStart,
      zone: MX,
      viewer: intervalsFor(sampleMexico, weekStart),
      partner: intervalsFor(sampleNetherlands, weekStart),
      calls: [call],
    });
    expect(days[1]!.cells[7]!.state).toBe("booked");
    expect(days[1]!.cells[8]!.state).toBe("both");
  });

  it("treats unmarked time as unmarked, not free", () => {
    const empty = buildHeatmapWeek({ weekStart: "2027-01-11", zone: MX, viewer: [], partner: [] });
    expect(empty.flatMap((d) => d.cells).every((c) => c.state === "unmarked")).toBe(true);
    expect(pickHighlight(empty, null)).toBeNull();
  });
});

describe("Europe/Amsterdam DST", () => {
  it("spring forward: on the Amsterdam clock, 02:00 on the last Sunday of March is skipped", () => {
    const days = week("2027-03-22", NL);
    const sunday = days[6]!;
    expect(sunday.date).toBe("2027-03-28");
    expect(sunday.cells[2]!).toMatchObject({ state: "skipped" });
    expect(sunday.cells[2]!.end - sunday.cells[2]!.start).toBe(0);
    expect(sunday.cells[1]!.end - sunday.cells[1]!.start).toBe(3_600_000);
    expect(sunday.cells[3]!.end - sunday.cells[3]!.start).toBe(3_600_000);
    // Only the skipped hour is affected.
    expect(days.flatMap((d) => d.cells).filter((c) => c.state === "skipped")).toHaveLength(1);
  });

  it("fall back: on the Amsterdam clock, 02:00 on the last Sunday of October starts at its first occurrence and spans two hours", () => {
    const days = week("2027-10-25", NL);
    const sunday = days[6]!;
    expect(sunday.date).toBe("2027-10-31");
    const cell = sunday.cells[2]!;
    expect(cell.repeated).toBe(true);
    expect(cell.end - cell.start).toBe(2 * 3_600_000);
    // First occurrence: 02:00 summer time (UTC+2) = 00:00 UTC.
    expect(DateTime.fromMillis(cell.start, { zone: "utc" }).toFormat("HH:mm")).toBe("00:00");
    expect(sunday.cells.filter((c) => c.repeated)).toHaveLength(1);
  });

  it("viewed from Mexico, the Netherlands' time shifts by an hour across the change", () => {
    const days = week("2027-03-22", MX);
    // Friday 07:00 in Mexico is 14:00 in the Netherlands (+7) before the change…
    expect(formatSlot(days[4]!.cells[7]!, NL)).toBe("Fri 26 Mar, 14:00–15:00");
    // …and the Monday after, 07:00 in Mexico is 15:00 there (+8).
    const next = week("2027-03-29", MX);
    expect(formatSlot(next[0]!.cells[7]!, NL)).toBe("Mon 29 Mar, 15:00–16:00");
    // The week of the change is flagged so the column labels aren't trusted blindly.
    expect(otherClockHours(days, MX, NL).shifts).toBe(true);
    expect(otherClockHours(week("2027-01-11", MX), MX, NL)).toMatchObject({ shifts: false });
    expect(otherClockHours(week("2027-01-11", MX), MX, NL).hours[7]).toBe(14);
  });
});

describe("helpers", () => {
  it("finds the Monday of the week on a given clock", () => {
    // Monday 03:00 in Amsterdam is still Sunday evening in Mexico.
    const instant = at("2027-01-18", "03:00", NL);
    expect(mondayOf(instant, NL)).toBe("2027-01-18");
    expect(mondayOf(instant, MX)).toBe("2027-01-11");
  });

  it("formats a slot ending at midnight as 24:00", () => {
    expect(formatSlot({ start: at("2027-01-11", "23:00", MX), end: at("2027-01-12", "00:00", MX) }, MX)).toBe(
      "Mon 11 Jan, 23:00–24:00",
    );
  });

  it("highlights the stretch happening now, then the next one, then the longest", () => {
    const days = week("2027-01-11", MX);
    const during = pickHighlight(days, at("2027-01-11", "07:30", MX));
    expect(during?.kind).toBe("now");
    expect(formatSlot(during!, MX)).toBe("Mon 11 Jan, 07:00–09:00");

    const before = pickHighlight(days, at("2027-01-11", "05:00", MX));
    expect(before?.kind).toBe("next");

    expect(pickHighlight(days, null)?.kind).toBe("longest");
  });
});

describe("rolling windows", () => {
  it("labels the month and the range, also across months and years", () => {
    expect(windowLabel("2026-12-02", 7)).toEqual({ month: "December 2026", range: "Wed 2 – Tue 8 Dec" });
    expect(windowLabel("2027-03-29", 7)).toEqual({ month: "Mar – Apr 2027", range: "Mon 29 Mar – Sun 4 Apr" });
    expect(windowLabel("2026-12-28", 7)).toEqual({ month: "Dec 2026 – Jan 2027", range: "Mon 28 Dec – Sun 3 Jan" });
  });

  it("starts on each person's own today", () => {
    // 2026-12-02 23:30 in Mexico City is already Thursday morning in Amsterdam.
    const instant = Date.parse("2026-12-03T05:30:00Z");
    expect(todayOn(MX, instant)).toBe("2026-12-02");
    expect(todayOn(NL, instant)).toBe("2026-12-03");
  });
});
