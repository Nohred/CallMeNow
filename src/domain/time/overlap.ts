import { DateTime } from "luxon";
import { z } from "zod";
import { defineReadFunction } from "../define";
import {
  LocalDateSchema,
  LocalSpanSchema,
  PersonScheduleSchema,
  UtcInstantSchema,
  type PersonSchedule,
} from "../schemas";
import {
  expandScheduleToUtc,
  formatDuration,
  localDaysWindow,
  toLocalSpan,
  toUtcIso,
} from "./expand";
import { duration, intersectIntervals, type Interval } from "./intervals";

/** Free intervals of one person inside `window`. */
function freeIntervals(person: PersonSchedule, window: Interval): Interval[] {
  return expandScheduleToUtc(person, window).filter((i) => i.label === "free");
}

/** Pure core: shared free UTC intervals of at least `minMinutes`, inside `window`. */
export function commonFreeIntervals(
  a: PersonSchedule,
  b: PersonSchedule,
  window: Interval,
  minMinutes: number,
): Interval[] {
  return intersectIntervals(freeIntervals(a, window), freeIntervals(b, window)).filter(
    (i) => duration(i) >= minMinutes * 60_000,
  );
}

export const findCommonFreeSlots = defineReadFunction({
  name: "findCommonFreeSlots",
  description:
    "Finds the time slots in which both partners are free, over a range of the viewer's local days. Each slot is returned in UTC and on both partners' clocks, so it can be shown in the viewer's time with the partner's time alongside.",
  input: z.object({
    viewer: PersonScheduleSchema.describe("Schedule of the person looking at the result."),
    partner: PersonScheduleSchema.describe("Schedule of the other partner."),
    fromDate: LocalDateSchema.describe("First day to search, as a local date in the viewer's time zone."),
    days: z
      .number()
      .int()
      .min(1)
      .max(14)
      .default(14)
      .describe("How many of the viewer's local days to search (1–14)."),
    minDurationMinutes: z
      .number()
      .int()
      .min(15)
      .max(240)
      .default(30)
      .describe("Shortest slot worth returning, in minutes (15–240)."),
  }),
  output: z.object({
    slots: z
      .array(
        z
          .object({
            start: UtcInstantSchema.describe("Slot start in UTC (inclusive)."),
            end: UtcInstantSchema.describe("Slot end in UTC (exclusive)."),
            durationMinutes: z.number().int().describe("Slot length in minutes."),
            viewerLocal: LocalSpanSchema.describe("The slot on the viewer's clock."),
            partnerLocal: LocalSpanSchema.describe("The slot on the partner's clock."),
          })
          .describe("A stretch of time in which both partners are free."),
      )
      .describe("Shared free slots, sorted by start time."),
  }),
  async handler({ viewer, partner, fromDate, days, minDurationMinutes }) {
    const window = localDaysWindow(fromDate, days, viewer.timeZone);
    const common = commonFreeIntervals(viewer, partner, window, minDurationMinutes);
    const lastDate = DateTime.fromISO(fromDate, { zone: "utc" }).plus({ days: days - 1 }).toISODate();
    const range = days === 1 ? `on ${fromDate}` : `between ${fromDate} and ${lastDate}`;
    const total = common.reduce((sum, i) => sum + duration(i), 0);

    return {
      slots: common.map((i) => ({
        start: toUtcIso(i.start),
        end: toUtcIso(i.end),
        durationMinutes: Math.round(duration(i) / 60_000),
        viewerLocal: toLocalSpan(i, viewer.timeZone),
        partnerLocal: toLocalSpan(i, partner.timeZone),
      })),
      summary:
        common.length === 0
          ? `No shared free time of at least ${minDurationMinutes} min ${range}.`
          : `Found ${common.length} shared free ${common.length === 1 ? "slot" : "slots"} ${range} (${formatDuration(total)} in total).`,
    };
  },
});
