import type { ChangeSource } from "../availability/store";

/**
 * Storage for calls and the calendar feed, bound to the signed-in user's own
 * session (RLS applies). Times are UTC ISO strings; `timeZone` is the zone of
 * the person who booked or last moved the call: weekly calls repeat at the
 * same local time on that clock.
 */
export interface CallRecord {
  id: string;
  startsAt: string;
  durationMin: number;
  recurrence: "none" | "weekly";
  status: "scheduled" | "cancelled";
  timeZone: string;
  /** True when the caller booked it. */
  bookedByMe: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface NewCall {
  startsAt: string;
  durationMin: number;
  recurrence: "none" | "weekly";
  timeZone: string;
}

export interface CallStore {
  /** The couple's calls that are still scheduled. */
  listCalls(): Promise<CallRecord[]>;
  getCall(id: string): Promise<CallRecord | null>;
  /** Inserts a call for the caller's couple and logs the change, atomically. */
  scheduleCall(call: NewCall, source: ChangeSource, logInput: Record<string, unknown>): Promise<CallRecord>;
  /** Changes or cancels a call (whole series) and logs the change, atomically. */
  updateCall(
    id: string,
    patch: Partial<NewCall> & { status?: "cancelled" },
    action: "rescheduleCall" | "cancelCall",
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<CallRecord>;
}

export interface CalendarStore {
  /** When the caller's current subscription link was created, or null if there is none. */
  getFeedCreatedAt(): Promise<string | null>;
  /** Creates a new link (revoking the old one) and returns the plain token exactly once. */
  regenerateFeedToken(source: ChangeSource): Promise<string>;
}
