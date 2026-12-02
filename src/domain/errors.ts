/**
 * Expected failures of domain functions, with a stable machine code (for the UI
 * and the future assistant) and an English message safe to show to the user.
 * The codes match the HINT values raised by the database RPCs.
 */
export const DOMAIN_ERROR_CODES = [
  "not_signed_in",
  "no_profile",
  "no_couple",
  "already_paired",
  "couple_full",
  "invite_invalid",
  "not_paired",
  "call_not_found",
  "in_the_past",
  "request_not_found",
  "request_closed",
  "too_many_requests",
  "invalid_input",
  "unexpected",
] as const;

export type DomainErrorCode = (typeof DOMAIN_ERROR_CODES)[number];

const DEFAULT_MESSAGES: Record<DomainErrorCode, string> = {
  not_signed_in: "You are not signed in.",
  no_profile: "Your profile is missing. Try signing out and in again.",
  no_couple: "Start a couple before inviting someone.",
  already_paired: "You are already part of a couple.",
  couple_full: "This couple already has two members.",
  invite_invalid: "This invite code is not valid. It may have been used or expired.",
  not_paired: "Pair up with your partner first.",
  call_not_found: "That call doesn’t exist any more. It may have been cancelled.",
  in_the_past: "That time has already passed. Pick a time in the future.",
  request_not_found: "That request doesn’t exist any more. It may have been withdrawn.",
  request_closed: "That request has already been answered or its time has passed.",
  too_many_requests: "You’ve asked for a lot of calls already. Wait for an answer first.",
  invalid_input: "Some of the information is not valid.",
  unexpected: "Something went wrong. Please try again.",
};

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string = DEFAULT_MESSAGES[code],
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export function isDomainErrorCode(value: unknown): value is DomainErrorCode {
  return typeof value === "string" && (DOMAIN_ERROR_CODES as readonly string[]).includes(value);
}
