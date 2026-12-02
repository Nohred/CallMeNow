import { describe, expect, it } from "vitest";
import { DomainValidationError, runDomainFunction } from "./run";
import { findCommonFreeSlots } from "./time/overlap";
import { MX, NL, ctx, everyDay, person } from "./time/test-helpers";

const find = (input: unknown) => runDomainFunction(findCommonFreeSlots, input, ctx);
const valid = {
  viewer: person(MX, everyDay("09:00", "10:00", "free")),
  partner: person(NL, everyDay("16:00", "17:00", "free")),
  fromDate: "2027-01-04",
};

async function expectInvalid(input: unknown, message: RegExp) {
  const error = await find(input).catch((e: unknown) => e);
  expect(error).toBeInstanceOf(DomainValidationError);
  expect((error as Error).message).toMatch(message);
}

describe("input validation", () => {
  it("accepts a valid request", async () => {
    await expect(find(valid)).resolves.toMatchObject({ slots: expect.any(Array) });
  });

  it("rejects an unknown time zone", async () => {
    await expectInvalid({ ...valid, viewer: person("Mars/Olympus_Mons", []) }, /IANA time zone/);
  });

  it("rejects a fixed offset written by hand", async () => {
    await expectInvalid({ ...valid, viewer: person("GMT+7", []) }, /IANA time zone/);
  });

  it("rejects 25:00 and a block starting at 24:00", async () => {
    await expectInvalid(
      { ...valid, viewer: person(MX, [{ weekday: "monday", start: "09:00", end: "25:00", status: "free" }]) },
      /HH:mm/,
    );
    await expectInvalid(
      { ...valid, viewer: person(MX, [{ weekday: "monday", start: "24:00", end: "02:00", status: "free" }]) },
      /cannot start at 24:00/,
    );
  });

  it("rejects an empty block", async () => {
    await expectInvalid(
      { ...valid, viewer: person(MX, [{ weekday: "monday", start: "09:00", end: "09:00", status: "free" }]) },
      /must differ/,
    );
  });

  it("rejects overlapping blocks on the same day", async () => {
    await expectInvalid(
      {
        ...valid,
        viewer: person(MX, [
          { weekday: "monday", start: "09:00", end: "12:00", status: "busy" },
          { weekday: "monday", start: "11:00", end: "13:00", status: "free" },
        ]),
      },
      /overlap on monday: 09:00–12:00 and 11:00–13:00/,
    );
  });

  it("rejects a night block that runs into the next morning's block", async () => {
    await expectInvalid(
      {
        ...valid,
        viewer: person(MX, [
          { weekday: "monday", start: "23:00", end: "07:00", status: "sleep" },
          { weekday: "tuesday", start: "06:00", end: "09:00", status: "busy" },
        ]),
      },
      /overlap on tuesday/,
    );
  });

  it("rejects overlapping exceptions", async () => {
    await expectInvalid(
      {
        ...valid,
        viewer: person(MX, [], [
          { date: "2027-01-06", start: "10:00", end: "12:00", status: "busy" },
          { date: "2027-01-06", start: "11:00", end: "13:00", status: "busy" },
        ]),
      },
      /Exceptions overlap on 2027-01-06/,
    );
  });

  it("rejects impossible dates and out-of-range numbers", async () => {
    await expectInvalid({ ...valid, fromDate: "2027-02-30" }, /real calendar date/);
    await expectInvalid({ ...valid, days: 15 }, /days/);
    await expectInvalid({ ...valid, minDurationMinutes: 5 }, /minDurationMinutes/);
  });
});
