/**
 * What the account functions need from storage. The app implements it on top of
 * the signed-in user's own Supabase session (so RLS always applies); tests use
 * an in-memory fake. Implementations throw DomainError for expected failures.
 */
export interface PersonRecord {
  displayName: string;
  timeZone: string;
}

export interface AccountRecord {
  me: PersonRecord;
  partner: PersonRecord | null;
  /** Null when the user has not started or joined a couple yet. */
  couple: { name: string | null; /** When the couple was started (UTC ISO). */ createdAt?: string } | null;
  /** Expiry of the couple's live (unused, unexpired) invite code, if any. */
  pendingInviteExpiresAt: string | null;
}

export interface AccountStore {
  /** The caller's account, or null when their profile does not exist. */
  getAccount(): Promise<AccountRecord | null>;
  updateProfile(patch: Partial<PersonRecord>): Promise<void>;
  createCouple(name: string | null): Promise<void>;
  /** Renames the caller's couple (null clears the name). */
  renameCouple(name: string | null): Promise<void>;
  /** Revokes any earlier unused code; returns the new plain code exactly once. */
  createInvite(): Promise<{ code: string; expiresAt: string }>;
  redeemInvite(code: string): Promise<void>;
  deleteAccount(): Promise<void>;
  /** Appends to change_log as the caller. */
  logChange(action: string, input: Record<string, unknown>, source: "ui" | "assistant"): Promise<void>;
}
