"use server";

import { refresh } from "next/cache";
import { regenerateCalendarFeed } from "@/domain/calls/calendar";
import { cancelCall, rescheduleCall, scheduleCall } from "@/domain/calls/functions";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";
import { errorState, type FormState } from "./state";

/* Thin wrappers over the call functions: plain data in, dry run first, then save. */

export interface CallInput {
  date: string;
  time: string;
  durationMinutes: number;
  repeat: "none" | "weekly";
}

export type CallResult = FormState<{ applied: boolean; warnings: string[] }>;

export async function bookCall(input: CallInput, dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(scheduleCall, { ...input, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: result.warnings } };
  } catch (error) {
    return errorState(error);
  }
}

export async function moveCall(callId: string, input: CallInput, dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(rescheduleCall, { callId, ...input, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: result.warnings } };
  } catch (error) {
    return errorState(error);
  }
}

export async function cancelCallAction(callId: string, dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(cancelCall, { callId, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: [] } };
  } catch (error) {
    return errorState(error);
  }
}

export async function createCalendarLink(dryRun: boolean): Promise<FormState<{ token: string | null }>> {
  try {
    const result = await runDomainFunction(regenerateCalendarFeed, { dryRun }, await getDomainContext());
    return { status: "success", message: result.summary, data: { token: result.token } };
  } catch (error) {
    return errorState(error);
  }
}
