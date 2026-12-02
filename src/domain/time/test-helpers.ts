import { createContext } from "../context";
import type { PersonSchedule, WeeklyRule } from "../schemas";
import { WEEKDAYS } from "./local";

export const MX = "America/Mexico_City";
export const NL = "Europe/Amsterdam";

export const ctx = createContext();

/** Same block on all seven days. */
export function everyDay(start: string, end: string, status: WeeklyRule["status"]): WeeklyRule[] {
  return WEEKDAYS.map((weekday) => ({ weekday, start, end, status }));
}

export function person(
  timeZone: string,
  weeklyRules: WeeklyRule[],
  overrides: PersonSchedule["overrides"] = [],
): PersonSchedule {
  return { timeZone, weeklyRules, overrides };
}

export const hours = (ms: number) => ms / 3_600_000;
