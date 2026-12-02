import "server-only";
import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import type { AccountRecord, AccountStore, PersonRecord } from "@/domain/account/store";
import { DomainError, isDomainErrorCode } from "@/domain/errors";
import type { Database } from "./database.types";

/**
 * AccountStore backed by the caller's own Supabase session: every query runs as
 * that user, so RLS and column grants decide what is visible and writable.
 * Pairing goes through the security-definer RPCs of the phase 2 migration.
 */
export class SupabaseAccountStore implements AccountStore {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly userId: string,
  ) {}

  async getAccount(): Promise<AccountRecord | null> {
    // RLS returns the caller's own profile plus their partner's, nothing else.
    const { data: profiles, error } = await this.supabase
      .from("profiles")
      .select("id, display_name, timezone, couple_id");
    if (error) throw toDomainError(error);

    const mine = profiles.find((p) => p.id === this.userId);
    if (!mine) return null;
    const partner = mine.couple_id
      ? profiles.find((p) => p.id !== this.userId && p.couple_id === mine.couple_id)
      : undefined;

    let couple: AccountRecord["couple"] = null;
    let pendingInviteExpiresAt: string | null = null;
    if (mine.couple_id) {
      const [coupleResult, inviteResult] = await Promise.all([
        this.supabase.from("couples").select("name, created_at").eq("id", mine.couple_id).maybeSingle(),
        this.supabase
          .from("invites")
          .select("expires_at")
          .eq("couple_id", mine.couple_id)
          .is("used_at", null)
          .gt("expires_at", new Date().toISOString())
          .order("expires_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ]);
      if (coupleResult.error) throw toDomainError(coupleResult.error);
      if (inviteResult.error) throw toDomainError(inviteResult.error);
      couple = {
        name: coupleResult.data?.name ?? null,
        ...(coupleResult.data?.created_at && { createdAt: new Date(coupleResult.data.created_at).toISOString() }),
      };
      pendingInviteExpiresAt = inviteResult.data ? new Date(inviteResult.data.expires_at).toISOString() : null;
    }

    return {
      me: toPerson(mine),
      partner: partner ? toPerson(partner) : null,
      couple,
      pendingInviteExpiresAt,
    };
  }

  async updateProfile(patch: Partial<PersonRecord>): Promise<void> {
    const { error } = await this.supabase
      .from("profiles")
      .update({
        ...(patch.displayName !== undefined && { display_name: patch.displayName }),
        ...(patch.timeZone !== undefined && { timezone: patch.timeZone }),
      })
      .eq("id", this.userId);
    if (error) throw toDomainError(error);
  }

  async createCouple(name: string | null): Promise<void> {
    const { error } = await this.supabase.rpc("create_couple", name ? { couple_name: name } : {});
    if (error) throw toDomainError(error);
  }

  async renameCouple(name: string | null): Promise<void> {
    const { data: me, error: meError } = await this.supabase.from("profiles").select("couple_id").eq("id", this.userId).single();
    if (meError) throw toDomainError(meError);
    if (!me.couple_id) throw new DomainError("no_couple");
    const { error } = await this.supabase.from("couples").update({ name }).eq("id", me.couple_id);
    if (error) throw toDomainError(error);
  }

  async createInvite(): Promise<{ code: string; expiresAt: string }> {
    const { data, error } = await this.supabase.rpc("create_invite");
    if (error) throw toDomainError(error);
    const row = data[0];
    if (!row) throw new DomainError("unexpected");
    return { code: row.code, expiresAt: new Date(row.expires_at).toISOString() };
  }

  async redeemInvite(code: string): Promise<void> {
    const { error } = await this.supabase.rpc("redeem_invite", { invite_code: code });
    if (error) throw toDomainError(error);
  }

  async deleteAccount(): Promise<void> {
    const { error } = await this.supabase.rpc("delete_my_account");
    if (error) throw toDomainError(error);
  }

  async logChange(action: string, input: Record<string, unknown>, source: "ui" | "assistant"): Promise<void> {
    const { error } = await this.supabase
      .from("change_log")
      .insert({ action, input: JSON.parse(JSON.stringify(input)), source });
    if (error) throw toDomainError(error);
  }
}

function toPerson(row: { display_name: string; timezone: string }): PersonRecord {
  return { displayName: row.display_name, timeZone: row.timezone };
}

/** RPCs put a stable code in HINT; anything else is logged and reported generically. */
export function toDomainError(error: PostgrestError): DomainError {
  if (isDomainErrorCode(error.hint)) return new DomainError(error.hint, error.message);
  if (error.code === "23514") {
    return new DomainError("invalid_input", "That value is not allowed. Check the name and time zone.");
  }
  console.error("Supabase error:", error.code, error.message);
  return new DomainError("unexpected");
}
