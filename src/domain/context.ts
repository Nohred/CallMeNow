import { DateTime } from "luxon";
import type { AccountStore } from "./account/store";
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
