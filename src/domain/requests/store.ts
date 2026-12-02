import type { ChangeSource } from "../availability/store";
import type { NewCall } from "../calls/store";

/*
 * Call requests: one partner asks the other for a call; the other accepts
 * (which books it) or declines. Storage is bound to the caller's session.
 * The stores return the other partner's email only to send them a message.
 */

export type CallRequestStatus = "pending" | "accepted" | "declined" | "cancelled";

export interface CallRequestRecord extends NewCall {
  id: string;
  note: string | null;
  status: CallRequestStatus;
  /** True when the caller made the request. */
  requestedByMe: boolean;
  callId: string | null;
  createdAt: string;
  respondedAt: string | null;
}

/** Who to email: the other partner. */
export interface Recipient {
  email: string;
  name: string;
  /** The caller's own display name, for the message. */
  senderName: string;
}

export interface CallRequestStore {
  /** The couple's requests whose time is after `since` (UTC ISO), newest first. */
  listRequests(since: string): Promise<CallRequestRecord[]>;
  getRequest(id: string): Promise<CallRequestRecord | null>;
  /** Saves a pending request and logs it, atomically. */
  requestCall(request: NewCall & { note: string | null }, source: ChangeSource, logInput: Record<string, unknown>): Promise<{ id: string; recipient: Recipient }>;
  /** Accepts (books the call) or declines a request made to the caller, atomically. */
  respond(
    id: string,
    response: "accept" | "decline",
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<{ status: CallRequestStatus; callId: string | null; recipient: Recipient }>;
  /** Withdraws the caller's own pending request. */
  cancel(id: string, source: ChangeSource, logInput: Record<string, unknown>): Promise<void>;
}

export interface MailMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
  /** Sending twice with the same key sends once. */
  idempotencyKey: string;
}

/** Sends email. Failures throw; callers treat email as best effort. */
export interface Mailer {
  send(message: MailMessage): Promise<void>;
}
