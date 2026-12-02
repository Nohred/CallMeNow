import type { AvailabilityStatus, LocalDate } from "../schemas";

/**
 * What the availability functions need from storage. The app implements it on
 * the signed-in user's own Supabase session (RLS applies); tests use a fake.
 * Weekly rules are stored as same-day pieces (weekday 0 = Monday … 6 = Sunday),
 * minutes since local midnight, so a block crossing midnight is two pieces.
 */
export interface DayBlock {
  startMin: number;
  /** Exclusive; 1440 = end of the day. */
  endMin: number;
  status: AvailabilityStatus;
}

export interface StoredRule extends DayBlock {
  /** 0 = Monday … 6 = Sunday. */
  weekday: number;
}

export interface StoredOverride extends DayBlock {
  date: LocalDate;
  note: string | null;
}

export interface StoredPerson {
  displayName: string;
  timeZone: string;
  rules: StoredRule[];
  overrides: StoredOverride[];
}

export type ChangeSource = "ui" | "assistant";

export interface AvailabilityStore {
  /**
   * The caller's and their partner's availability. Overrides are returned
   * from `overridesFrom` (a local date) onward.
   */
  getSchedules(overridesFrom: LocalDate): Promise<{ me: StoredPerson; partner: StoredPerson | null }>;
  /** Atomically replaces all of the caller's weekly rules and logs the change. */
  replaceWeeklyRules(rules: StoredRule[], source: ChangeSource, logInput: Record<string, unknown>): Promise<void>;
  /** Atomically replaces the caller's exceptions on one date and logs the change. */
  replaceDayOverrides(
    date: LocalDate,
    blocks: Array<DayBlock & { note: string | null }>,
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<void>;
  /** Deletes exceptions in [fromDate, toDate] or the whole typical week; returns the number of rows removed. */
  clearAvailability(
    scope: "exceptions" | "typicalWeek",
    range: { fromDate: LocalDate; toDate: LocalDate } | null,
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<number>;
}
