import { DateTime } from "luxon";
import type { AccountStore } from "./account/store";
import type { AvailabilityStore } from "./availability/store";
import type { CalendarStore, CallStore } from "./calls/store";
import type { CallRequestStore, Mailer } from "./requests/store";
import { DomainError } from "./errors";

/**
 * Everything a domain function may know about who is calling and when.
 * Handlers receive it explicitly so the same function serves the UI, Server
 * Actions and (later) the LLM assistant. Stores are bound to the user's own
 * Supabase session, so RLS applies to every caller, the assistant included.
 */
export interface DomainContext {
  /** Authenticated user id, or null for pure computations with no user. */
  userId: string | null;
  /** Who triggered the call; recorded in change_log for write functions. */
  source: "ui" | "assistant";
  /** Current instant. Injected so tests are deterministic. */
  now: () => DateTime;
  /** Account and pairing storage for the signed-in user (absent when signed out). */
  accounts?: AccountStore;
  /** Weekly rules and exceptions of the caller and their partner. */
  availability?: AvailabilityStore;
  /** The couple's calls. */
  calls?: CallStore;
  /** The caller's calendar subscription link. */
  calendar?: CalendarStore;
  /** Call requests between the two partners. */
  requests?: CallRequestStore;
  /** Sends email (call requests and their answers). */
  mailer?: Mailer;
  /** Absolute origin of the app, for links in emails (e.g. "https://callmenow.nohred.com"). */
  appUrl?: string;
}

export function createContext(overrides: Partial<DomainContext> = {}): DomainContext {
  return {
    userId: null,
    source: "ui",
    now: () => DateTime.utc(),
    ...overrides,
  };
}

/** The account store of a signed-in caller, or a not_signed_in error. */
export function requireAccounts(ctx: DomainContext): AccountStore {
  if (!ctx.userId || !ctx.accounts) throw new DomainError("not_signed_in");
  return ctx.accounts;
}

/** The availability store of a signed-in caller, or a not_signed_in error. */
export function requireAvailability(ctx: DomainContext): AvailabilityStore {
  if (!ctx.userId || !ctx.availability) throw new DomainError("not_signed_in");
  return ctx.availability;
}

/** The call store of a signed-in caller, or a not_signed_in error. */
export function requireCalls(ctx: DomainContext): CallStore {
  if (!ctx.userId || !ctx.calls) throw new DomainError("not_signed_in");
  return ctx.calls;
}

/** The calendar store of a signed-in caller, or a not_signed_in error. */
export function requireCalendar(ctx: DomainContext): CalendarStore {
  if (!ctx.userId || !ctx.calendar) throw new DomainError("not_signed_in");
  return ctx.calendar;
}

/** The call-request store of a signed-in caller, or a not_signed_in error. */
export function requireRequests(ctx: DomainContext): CallRequestStore {
  if (!ctx.userId || !ctx.requests) throw new DomainError("not_signed_in");
  return ctx.requests;
}
