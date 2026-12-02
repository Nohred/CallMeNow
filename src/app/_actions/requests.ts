"use server";

import { refresh } from "next/cache";
import { cancelCallRequest, requestCall, respondToCallRequest } from "@/domain/requests/functions";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";
import type { CallInput, CallResult } from "./calls";
import { errorState } from "./state";

/* Thin wrappers over the call-request functions: dry run first, then save. */

export async function askForCall(input: CallInput & { note?: string }, dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(requestCall, { ...input, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: result.warnings } };
  } catch (error) {
    return errorState(error);
  }
}

export async function answerRequest(requestId: string, response: "accept" | "decline", dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(respondToCallRequest, { requestId, response, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: [] } };
  } catch (error) {
    return errorState(error);
  }
}

export async function withdrawRequest(requestId: string, dryRun: boolean): Promise<CallResult> {
  try {
    const result = await runDomainFunction(cancelCallRequest, { requestId, dryRun }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary, data: { applied: result.applied, warnings: [] } };
  } catch (error) {
    return errorState(error);
  }
}
