import type { PersonSchedule, WeeklyRule } from "@/domain/schemas";

/*
 * Sample typical weeks for the design preview and the heatmap tests. Not used
 * for real people: real schedules arrive with phase 3.
 */

const WEEKDAYS_ONLY = ["monday", "tuesday", "wednesday", "thursday", "friday"] as const;
const WEEKEND = ["saturday", "sunday"] as const;

const rules = (days: readonly WeeklyRule["weekday"][], blocks: [string, string, WeeklyRule["status"]][]): WeeklyRule[] =>
  days.flatMap((weekday) => blocks.map(([start, end, status]) => ({ weekday, start, end, status })));

/** Someone in Mexico: office hours with a lunch break, asleep 23:00–07:00. */
export const sampleMexico: PersonSchedule = {
  timeZone: "America/Mexico_City",
  weeklyRules: [
    ...rules(WEEKDAYS_ONLY, [
      ["00:00", "07:00", "sleep"],
      ["07:00", "09:00", "free"],
      ["09:00", "13:00", "busy"],
      ["13:00", "14:30", "free"],
      ["14:30", "18:00", "busy"],
      ["18:00", "23:00", "free"],
      ["23:00", "24:00", "sleep"],
    ]),
    ...rules(WEEKEND, [
      ["00:00", "08:00", "sleep"],
      ["08:00", "23:30", "free"],
      ["23:30", "24:00", "sleep"],
    ]),
  ],
  overrides: [],
};

/** Someone in the Netherlands: mornings busy, free afternoons and evenings, asleep 23:30–07:30. */
export const sampleNetherlands: PersonSchedule = {
  timeZone: "Europe/Amsterdam",
  weeklyRules: [
    ...rules(WEEKDAYS_ONLY, [
      ["00:00", "07:30", "sleep"],
      ["07:30", "08:30", "free"],
      ["08:30", "14:00", "busy"],
      ["14:00", "23:30", "free"],
      ["23:30", "24:00", "sleep"],
    ]),
    ...rules(WEEKEND, [
      ["00:00", "09:00", "sleep"],
      ["09:00", "12:00", "busy"],
      ["12:00", "24:00", "free"],
    ]),
  ],
  overrides: [],
};
