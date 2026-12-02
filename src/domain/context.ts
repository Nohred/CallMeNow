import { DateTime } from "luxon";

/**
 * Everything a domain function may know about who is calling and when.
 * Handlers receive it explicitly so the same function serves the UI, Server
 * Actions and (later) the LLM assistant. Data repositories bound to the user's
 * own Supabase session (so RLS applies) get added here in phases 2–3.
 */
export interface DomainContext {
  /** Authenticated user id, or null for pure computations with no user. */
  userId: string | null;
  /** Who triggered the call; recorded in change_log for write functions. */
  source: "ui" | "assistant";
  /** Current instant. Injected so tests are deterministic. */
  now: () => DateTime;
}

export function createContext(overrides: Partial<DomainContext> = {}): DomainContext {
  return {
    userId: null,
    source: "ui",
    now: () => DateTime.utc(),
    ...overrides,
  };
}
