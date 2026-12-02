import { z } from "zod";
import type { DomainFunction } from "./define";
import { expandWeeklyAvailability } from "./time/expand";
import { findCommonFreeSlots } from "./time/overlap";
import {
  createInviteCode,
  deleteMyAccount,
  getMyAccount,
  joinCouple,
  renameCouple,
  startCouple,
  updateMyProfile,
} from "./account/functions";
import {
  addAvailabilityOverride,
  clearAvailability,
  getMyAvailability,
  setWeeklyAvailability,
} from "./availability/functions";
import { getCalendarFeed, regenerateCalendarFeed } from "./calls/calendar";
import { cancelCall, listUpcomingCalls, rescheduleCall, scheduleCall } from "./calls/functions";
import { cancelCallRequest, listCallRequests, requestCall, respondToCallRequest } from "./requests/functions";

/**
 * Every domain function the app exposes. The UI and Server Actions call them
 * through runDomainFunction(); the future assistant will receive the same list
 * as tool definitions via toToolDefinitions().
 *
 * Write functions all take `dryRun` and return `applied` + `summary`.
 */
export const domainRegistry = [
  expandWeeklyAvailability,
  findCommonFreeSlots,
  getMyAccount,
  updateMyProfile,
  startCouple,
  createInviteCode,
  joinCouple,
  deleteMyAccount,
  renameCouple,
  getMyAvailability,
  setWeeklyAvailability,
  addAvailabilityOverride,
  clearAvailability,
  scheduleCall,
  rescheduleCall,
  cancelCall,
  listUpcomingCalls,
  getCalendarFeed,
  regenerateCalendarFeed,
  requestCall,
  respondToCallRequest,
  cancelCallRequest,
  listCallRequests,
] as const;

export type DomainFunctionName = (typeof domainRegistry)[number]["name"];

export function getDomainFunction(name: string): DomainFunction | undefined {
  return (domainRegistry as readonly DomainFunction[]).find((fn) => fn.name === name);
}

export interface ToolDefinition {
  name: string;
  description: string;
  kind: "read" | "write";
  /** JSON Schema of the input, as LLM tool-calling APIs expect it. */
  inputSchema: Record<string, unknown>;
}

/** JSON Schema tool definitions for an LLM (input side: defaults make fields optional). */
export function toToolDefinitions(): ToolDefinition[] {
  return (domainRegistry as readonly DomainFunction[]).map((fn) => ({
    name: fn.name,
    description: fn.description,
    kind: fn.kind,
    inputSchema: z.toJSONSchema(fn.input, { io: "input", unrepresentable: "throw" }) as Record<
      string,
      unknown
    >,
  }));
}
