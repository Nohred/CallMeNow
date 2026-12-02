"use server";

import { refresh } from "next/cache";
import {
  addAvailabilityOverride,
  clearAvailability,
  setWeeklyAvailability,
} from "@/domain/availability/functions";
import { runDomainFunction } from "@/domain/run";
import type { WeeklyRule } from "@/domain/schemas";
import { getDomainContext } from "@/lib/auth";
import { errorState, type FormState } from "./state";

/*
 * Thin wrappers over the availability functions. Each takes plain data from a
 * client component and a `dryRun` flag: the UI previews the summary first,
 * then calls again with dryRun false to save. No business logic lives here.
 */

export type WriteResult = FormState<{ applied: boolean }>;

export async function saveWeek(rules: WeeklyRule[], dryRun: boolean): Promise<WriteResult> {
  try {
    const result = await runDomainFunction(setWeeklyAvailability, { rules, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied } };
  } catch (error) {
    return errorState(error);
  }
}

export interface ExceptionInput {
  date: string;
  blocks: Array<{ start: string; end: string; status: WeeklyRule["status"] }>;
  note?: string;
}

export async function saveException(input: ExceptionInput, dryRun: boolean): Promise<WriteResult> {
  try {
    const result = await runDomainFunction(
      addAvailabilityOverride,
      { ...input, restOfDay: "free", dryRun },
      await getDomainContext(),
    );
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied } };
  } catch (error) {
    return errorState(error);
  }
}

export async function clearException(date: string, dryRun: boolean): Promise<WriteResult> {
  try {
    const result = await runDomainFunction(
      clearAvailability,
      { scope: "exceptions", fromDate: date, toDate: date, dryRun },
      await getDomainContext(),
    );
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied } };
  } catch (error) {
    return errorState(error);
  }
}
