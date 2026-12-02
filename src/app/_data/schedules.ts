import "server-only";
import { DateTime } from "luxon";
import { cache } from "react";
import { getMyAvailability } from "@/domain/availability/functions";
import { listUpcomingCalls } from "@/domain/calls/functions";
import { listCallRequests } from "@/domain/requests/functions";
import { runDomainFunction } from "@/domain/run";
import { expandWeeklyAvailability } from "@/domain/time/expand";
import type { LocalDate, PersonSchedule } from "@/domain/schemas";
import { getDomainContext } from "@/lib/auth";
import type { StatusInterval } from "@/app/_components/heatmap/model";
import { loadAccount } from "./account";

/** Both people's availability (typical week + upcoming exceptions), once per request. */
export const loadAvailability = cache(async () => {
  await loadAccount(); // signed-in check and redirects
  return runDomainFunction(getMyAvailability, {}, await getDomainContext());
});

export type PersonAvailability = NonNullable<Awaited<ReturnType<typeof loadAvailability>>["partner"]>;

/**
 * One person's labeled UTC intervals covering `days` local days from
 * `fromDate` on the clock of `displayZone`. Expanded by the domain function in
 * the person's own zone, with a day of margin on each side, since the two
 * clocks disagree about where a day starts.
 */
/** A person's availability in the shape the time domain functions take. */
export function toSchedule(person: PersonAvailability): PersonSchedule {
  return {
    timeZone: person.timeZone,
    weeklyRules: person.weeklyRules,
    overrides: person.exceptions.map((e) => ({
      date: e.date,
      start: e.start,
      end: e.end,
      status: e.status,
      ...(e.note ? { note: e.note } : {}),
    })),
  };
}

export async function expandForDisplay(
  person: PersonAvailability,
  fromDate: LocalDate,
  days: number,
): Promise<StatusInterval[]> {
  const result = await runDomainFunction(
    expandWeeklyAvailability,
    {
      schedule: toSchedule(person),
      fromDate: DateTime.fromISO(fromDate, { zone: "utc" }).minus({ days: 1 }).toISODate()!,
      days: days + 2,
    },
    await getDomainContext(),
  );
  return result.intervals.map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end), status: i.status }));
}

/** Upcoming call occurrences (both clocks), once per request. */
export const loadUpcomingCalls = cache(async (days: number) => {
  await loadAccount();
  return runDomainFunction(listUpcomingCalls, { days }, await getDomainContext());
});

/** Recent call requests between the two of us (both directions), once per request. */
export const loadCallRequests = cache(async () => {
  await loadAccount();
  return runDomainFunction(listCallRequests, {}, await getDomainContext());
});

export type CallRequestView = Awaited<ReturnType<typeof loadCallRequests>>["requests"][number];
