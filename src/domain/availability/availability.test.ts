import { DateTime } from "luxon";
import { beforeEach, describe, expect, it } from "vitest";
import { createContext } from "../context";
import { DomainError } from "../errors";
import { DomainValidationError, runDomainFunction } from "../run";
import { MX, NL } from "../time/test-helpers";
import { FakeAvailabilityStore } from "./fake-store";
import {
  addAvailabilityOverride,
  clearAvailability,
  getMyAvailability,
  setWeeklyAvailability,
} from "./functions";
import {
  blocksToHours,
  describeWeek,
  emptyWeek,
  gridToRules,
  hoursToBlocks,
  rulesToStored,
  storedToGrid,
} from "./grid";

let store: FakeAvailabilityStore;
const NOW = DateTime.fromISO("2027-03-20T12:00:00Z");
const ctx = (source: "ui" | "assistant" = "ui") =>
  createContext({ userId: "u-ana", source, availability: store, now: () => NOW });

beforeEach(() => {
  store = new FakeAvailabilityStore(
    { displayName: "Ana", timeZone: MX, rules: [], overrides: [] },
    { displayName: "Ben", timeZone: NL, rules: [], overrides: [] },
  );
});

describe("painting grid helpers", () => {
  it("turns hours into runs and back", () => {
    const hours = blocksToHours([]);
    hours.fill("busy", 9, 18);
    hours[23] = "sleep";
    expect(hoursToBlocks(hours)).toEqual([
      { startMin: 0, endMin: 540, status: "free" },
      { startMin: 540, endMin: 1080, status: "busy" },
      { startMin: 1080, endMin: 1380, status: "free" },
      { startMin: 1380, endMin: 1440, status: "sleep" },
    ]);
    expect(blocksToHours(hoursToBlocks(hours))).toEqual(hours);
  });

  it("counts unpainted time as free and picks the majority status for partial hours", () => {
    const hours = blocksToHours([
      { startMin: 570, endMin: 600, status: "busy" }, // 09:30–10:00: half → free wins ties
      { startMin: 600, endMin: 645, status: "busy" }, // 10:00–10:45: busy
    ]);
    expect(hours[9]).toBe("free");
    expect(hours[10]).toBe("busy");
    expect(hours[11]).toBe("free");
  });

  it("round-trips a whole week through rules and storage", () => {
    const grid = emptyWeek();
    grid.monday.fill("busy", 9, 18);
    grid.sunday.fill("sleep", 0, 7);
    const stored = rulesToStored(gridToRules(grid), true);
    expect(storedToGrid(stored)).toEqual(grid);
  });

  it("splits blocks that cross midnight into the next weekday", () => {
    const stored = rulesToStored([{ weekday: "sunday", start: "23:00", end: "07:00", status: "sleep" }], false);
    expect(stored).toEqual([
      { weekday: 0, startMin: 0, endMin: 420, status: "sleep" },
      { weekday: 6, startMin: 1380, endMin: 1440, status: "sleep" },
    ]);
  });

  it("describes a week grouping identical days", () => {
    const grid = emptyWeek();
    for (const d of ["monday", "tuesday", "wednesday", "thursday", "friday"] as const) grid[d].fill("busy", 9, 18);
    expect(describeWeek(rulesToStored(gridToRules(grid), true))).toBe(
      "Mon–Fri 09:00–18:00 busy; Sat, Sun all free",
    );
  });
});

describe("setWeeklyAvailability", () => {
  const workWeek = [
    ...(["monday", "tuesday", "wednesday", "thursday", "friday"] as const).map((weekday) => ({
      weekday,
      start: "09:00",
      end: "18:00",
      status: "busy" as const,
    })),
  ];

  it("previews without saving, then saves and logs once", async () => {
    const preview = await runDomainFunction(setWeeklyAvailability, { rules: workWeek, dryRun: true }, ctx());
    expect(preview.applied).toBe(false);
    expect(preview.summary).toBe("Would save your typical week. Every day: Mon–Fri 09:00–18:00 busy; Sat, Sun all free.");
    expect(store.me.rules).toEqual([]);
    expect(store.log).toEqual([]);

    const saved = await runDomainFunction(setWeeklyAvailability, { rules: workWeek }, ctx("assistant"));
    expect(saved.applied).toBe(true);
    expect(store.log).toEqual([
      { action: "setWeeklyAvailability", input: { rules: workWeek, unmarkedTime: "free" }, source: "assistant" },
    ]);
    // Unmarked time is saved as explicit free blocks: every day is fully covered.
    for (let d = 0; d < 7; d++) {
      const day = store.me.rules.filter((r) => r.weekday === d);
      expect(day.reduce((sum, r) => sum + r.endMin - r.startMin, 0)).toBe(1440);
    }
  });

  it("reports only the days that change", async () => {
    await runDomainFunction(setWeeklyAvailability, { rules: workWeek }, ctx());
    const next = workWeek.map((r) => (r.weekday === "friday" ? { ...r, end: "14:00" } : r));
    const result = await runDomainFunction(setWeeklyAvailability, { rules: next, dryRun: true }, ctx());
    expect(result.changedDays).toEqual(["friday"]);
    expect(result.summary).toBe("Would save your typical week. Changes: Fri 09:00–14:00 busy.");
  });

  it("says when nothing changes and does not write", async () => {
    await runDomainFunction(setWeeklyAvailability, { rules: workWeek }, ctx());
    const again = await runDomainFunction(setWeeklyAvailability, { rules: workWeek }, ctx());
    expect(again.applied).toBe(false);
    expect(again.summary).toMatch(/Nothing changes/);
    expect(store.log).toHaveLength(1);
  });

  it("can leave unmarked time unmarked", async () => {
    await runDomainFunction(setWeeklyAvailability, { rules: workWeek, unmarkedTime: "unmarked" }, ctx());
    expect(store.me.rules.every((r) => r.status === "busy")).toBe(true);
  });

  it("rejects overlapping blocks", async () => {
    await expect(
      runDomainFunction(
        setWeeklyAvailability,
        {
          rules: [
            { weekday: "monday", start: "09:00", end: "12:00", status: "busy" },
            { weekday: "monday", start: "11:00", end: "13:00", status: "sleep" },
          ],
        },
        ctx(),
      ),
    ).rejects.toBeInstanceOf(DomainValidationError);
  });

  it("needs a signed-in caller", async () => {
    await expect(
      runDomainFunction(setWeeklyAvailability, { rules: workWeek }, createContext()),
    ).rejects.toMatchObject({ code: "not_signed_in" });
  });
});

describe("getMyAvailability", () => {
  it("returns both people in their own local time", async () => {
    await runDomainFunction(
      setWeeklyAvailability,
      { rules: [{ weekday: "monday", start: "09:00", end: "18:00", status: "busy" }] },
      ctx(),
    );
    const result = await runDomainFunction(getMyAvailability, {}, ctx());
    expect(result.me.hasTypicalWeek).toBe(true);
    expect(result.me.weeklyRules[0]).toEqual({ weekday: "monday", start: "00:00", end: "09:00", status: "free" });
    expect(result.partner).toMatchObject({ displayName: "Ben", timeZone: NL, hasTypicalWeek: false });
    expect(result.summary).toMatch(/Ben’s typical week is not set yet/);
  });
});

describe("addAvailabilityOverride", () => {
  it("previews and saves an exception that replaces only its own date", async () => {
    store.me.overrides = [
      { date: "2027-03-26", startMin: 0, endMin: 1440, status: "busy", note: null },
      { date: "2027-03-27", startMin: 0, endMin: 600, status: "sleep", note: null },
    ];
    const input = {
      date: "2027-03-26",
      blocks: [{ start: "08:00", end: "20:00", status: "busy" }],
      note: "Exam",
    };
    const preview = await runDomainFunction(addAvailabilityOverride, { ...input, dryRun: true }, ctx());
    expect(preview.applied).toBe(false);
    expect(preview.replacedBlocks).toBe(1);
    expect(preview.summary).toBe(
      "Would mark Fri 26 Mar 2027 (Exam): 08:00–20:00 busy. The rest of the day follows your typical week.",
    );
    expect(store.log).toEqual([]);

    await runDomainFunction(addAvailabilityOverride, input, ctx());
    expect(store.me.overrides).toEqual([
      { date: "2027-03-27", startMin: 0, endMin: 600, status: "sleep", note: null },
      { date: "2027-03-26", startMin: 480, endMin: 1200, status: "busy", note: "Exam" },
    ]);
    expect(store.log[0]?.action).toBe("addAvailabilityOverride");
  });

  it("paints a whole day when the rest of the day is free", async () => {
    const result = await runDomainFunction(
      addAvailabilityOverride,
      { date: "2027-03-28", blocks: [{ start: "10:00", end: "12:00", status: "busy" }], restOfDay: "free" },
      ctx(),
    );
    expect(result.exceptions.map((e) => `${e.start}-${e.end} ${e.status}`)).toEqual([
      "00:00-10:00 free",
      "10:00-12:00 busy",
      "12:00-24:00 free",
    ]);
  });

  it("rejects dates in the past and overlapping blocks", async () => {
    await expect(
      runDomainFunction(addAvailabilityOverride, { date: "2027-03-19", blocks: [{ start: "08:00", end: "09:00", status: "busy" }] }, ctx()),
    ).rejects.toMatchObject({ code: "in_the_past" });
    await expect(
      runDomainFunction(
        addAvailabilityOverride,
        {
          date: "2027-03-22",
          blocks: [
            { start: "08:00", end: "10:00", status: "busy" },
            { start: "09:00", end: "11:00", status: "sleep" },
          ],
        },
        ctx(),
      ),
    ).rejects.toBeInstanceOf(DomainError);
  });

  it("rejects blocks that end before they start", async () => {
    await expect(
      runDomainFunction(addAvailabilityOverride, { date: "2027-03-22", blocks: [{ start: "20:00", end: "08:00", status: "busy" }] }, ctx()),
    ).rejects.toBeInstanceOf(DomainValidationError);
  });
});

describe("clearAvailability", () => {
  beforeEach(() => {
    store.me.overrides = [
      { date: "2027-03-22", startMin: 0, endMin: 1440, status: "busy", note: "Trip" },
      { date: "2027-03-23", startMin: 0, endMin: 600, status: "busy", note: "Trip" },
      { date: "2027-03-23", startMin: 600, endMin: 1440, status: "free", note: "Trip" },
      { date: "2027-04-10", startMin: 0, endMin: 1440, status: "busy", note: null },
    ];
  });

  it("previews and removes exceptions in a range", async () => {
    const input = { scope: "exceptions", fromDate: "2027-03-22", toDate: "2027-03-31" };
    const preview = await runDomainFunction(clearAvailability, { ...input, dryRun: true }, ctx());
    expect(preview).toMatchObject({ removedBlocks: 3, applied: false });
    expect(preview.summary).toBe(
      "Would remove the exceptions on 2 days (Mon 22 Mar 2027 – Wed 31 Mar 2027); those days follow your typical week again.",
    );
    const done = await runDomainFunction(clearAvailability, input, ctx());
    expect(done.applied).toBe(true);
    expect(store.me.overrides.map((o) => o.date)).toEqual(["2027-04-10"]);
  });

  it("says when there is nothing to clear and does not write", async () => {
    const result = await runDomainFunction(clearAvailability, { scope: "exceptions", fromDate: "2027-05-01" }, ctx());
    expect(result).toMatchObject({ removedBlocks: 0, applied: false });
    expect(store.log).toEqual([]);
  });

  it("erases the typical week", async () => {
    store.me.rules = [{ weekday: 0, startMin: 0, endMin: 1440, status: "busy" }];
    const result = await runDomainFunction(clearAvailability, { scope: "typicalWeek" }, ctx());
    expect(result).toMatchObject({ removedBlocks: 1, applied: true });
    expect(store.me.rules).toEqual([]);
  });
});
