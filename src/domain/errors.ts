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
