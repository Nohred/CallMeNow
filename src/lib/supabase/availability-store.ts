import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AvailabilityStore,
  ChangeSource,
  DayBlock,
  StoredPerson,
  StoredRule,
} from "@/domain/availability/store";
import { DomainError } from "@/domain/errors";
import type { LocalDate } from "@/domain/schemas";
import { toDomainError } from "./account-store";
import type { Database } from "./database.types";

const json = (value: unknown) => JSON.parse(JSON.stringify(value));

/**
 * AvailabilityStore on the caller's own Supabase session. RLS returns the
 * caller's rows and their partner's; writes go through the atomic RPCs that
 * also append to change_log.
 */
export class SupabaseAvailabilityStore implements AvailabilityStore {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly userId: string,
  ) {}

  async getSchedules(overridesFrom: LocalDate): Promise<{ me: StoredPerson; partner: StoredPerson | null }> {
    const [profiles, rules, overrides] = await Promise.all([
      this.supabase.from("profiles").select("id, display_name, timezone, couple_id"),
      this.supabase.from("availability_rules").select("user_id, weekday, start_min, end_min, status"),
      this.supabase
        .from("availability_overrides")
        .select("user_id, date, start_min, end_min, status, note")
        .gte("date", overridesFrom),
    ]);
    for (const result of [profiles, rules, overrides]) if (result.error) throw toDomainError(result.error);

    const mine = profiles.data!.find((p) => p.id === this.userId);
    if (!mine) throw new DomainError("no_profile");
    const partner = mine.couple_id
      ? profiles.data!.find((p) => p.id !== this.userId && p.couple_id === mine.couple_id)
      : undefined;

    const person = (p: { id: string; display_name: string; timezone: string }): StoredPerson => ({
      displayName: p.display_name,
      timeZone: p.timezone,
      rules: rules
        .data!.filter((r) => r.user_id === p.id)
        .map((r) => ({ weekday: r.weekday, startMin: r.start_min, endMin: r.end_min, status: r.status })),
      overrides: overrides
        .data!.filter((o) => o.user_id === p.id)
        .map((o) => ({ date: o.date, startMin: o.start_min, endMin: o.end_min, status: o.status, note: o.note })),
    });
    return { me: person(mine), partner: partner ? person(partner) : null };
  }

  async replaceWeeklyRules(rules: StoredRule[], source: ChangeSource, logInput: Record<string, unknown>) {
    const { error } = await this.supabase.rpc("replace_weekly_rules", {
      rules: rules.map((r) => ({ weekday: r.weekday, start_min: r.startMin, end_min: r.endMin, status: r.status })),
      change_source: source,
      change_input: json(logInput),
    });
    if (error) throw toDomainError(error);
  }

  async replaceDayOverrides(
    date: LocalDate,
    blocks: Array<DayBlock & { note: string | null }>,
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ) {
    const { error } = await this.supabase.rpc("replace_day_overrides", {
      day: date,
      overrides: blocks.map((b) => ({ start_min: b.startMin, end_min: b.endMin, status: b.status, note: b.note })),
      change_source: source,
      change_input: json(logInput),
    });
    if (error) throw toDomainError(error);
  }

  async clearAvailability(
    scope: "exceptions" | "typicalWeek",
    range: { fromDate: LocalDate; toDate: LocalDate } | null,
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<number> {
    const { data, error } = await this.supabase.rpc("clear_availability", {
      scope,
      // The RPC ignores the dates for the typical week; PostgREST still needs the arguments.
      from_date: range?.fromDate ?? "1970-01-01",
      to_date: range?.toDate ?? "1970-01-01",
      change_source: source,
      change_input: json(logInput),
    });
    if (error) throw toDomainError(error);
    return data;
  }
}
