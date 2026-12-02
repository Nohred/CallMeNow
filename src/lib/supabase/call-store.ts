import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChangeSource } from "@/domain/availability/store";
import type { CalendarStore, CallRecord, CallStore, NewCall } from "@/domain/calls/store";
import { DomainError } from "@/domain/errors";
import { toDomainError } from "./account-store";
import type { Database } from "./database.types";

type CallRow = Database["public"]["Tables"]["calls"]["Row"];
const json = (value: unknown) => JSON.parse(JSON.stringify(value));
const isoUtc = (value: string) => new Date(value).toISOString().replace(".000Z", "Z");

/** CallStore on the caller's own session; writes go through schedule_call / update_call. */
export class SupabaseCallStore implements CallStore {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly userId: string,
  ) {}

  private toRecord(row: CallRow): CallRecord {
    return {
      id: row.id,
      startsAt: isoUtc(row.starts_at),
      durationMin: row.duration_min,
      recurrence: row.recurrence,
      status: row.status,
      timeZone: row.time_zone,
      bookedByMe: row.created_by === this.userId,
      createdAt: isoUtc(row.created_at),
      updatedAt: isoUtc(row.updated_at),
    };
  }

  async listCalls(): Promise<CallRecord[]> {
    const { data, error } = await this.supabase.from("calls").select("*").eq("status", "scheduled").order("starts_at");
    if (error) throw toDomainError(error);
    return data.map((row) => this.toRecord(row));
  }

  async getCall(id: string): Promise<CallRecord | null> {
    const { data, error } = await this.supabase.from("calls").select("*").eq("id", id).maybeSingle();
    if (error) throw toDomainError(error);
    return data ? this.toRecord(data) : null;
  }

  async scheduleCall(call: NewCall, source: ChangeSource, logInput: Record<string, unknown>): Promise<CallRecord> {
    const { data, error } = await this.supabase
      .rpc("schedule_call", {
        starts_at: call.startsAt,
        duration_min: call.durationMin,
        recurrence: call.recurrence,
        time_zone: call.timeZone,
        change_source: source,
        change_input: json(logInput),
      })
      .single();
    if (error) throw toDomainError(error);
    return this.toRecord(data as CallRow);
  }

  async updateCall(
    id: string,
    patch: Partial<NewCall> & { status?: "cancelled" },
    action: "rescheduleCall" | "cancelCall",
    source: ChangeSource,
    logInput: Record<string, unknown>,
  ): Promise<CallRecord> {
    const { data, error } = await this.supabase
      .rpc("update_call", {
        call_id: id,
        ...(patch.startsAt && { new_starts_at: patch.startsAt }),
        ...(patch.durationMin && { new_duration_min: patch.durationMin }),
        ...(patch.recurrence && { new_recurrence: patch.recurrence }),
        ...(patch.timeZone && { new_time_zone: patch.timeZone }),
        ...(patch.status && { new_status: patch.status }),
        action,
        change_source: source,
        change_input: json(logInput),
      })
      .single();
    if (error) throw toDomainError(error);
    if (!data) throw new DomainError("call_not_found");
    return this.toRecord(data as CallRow);
  }
}

/** CalendarStore on the caller's own session. */
export class SupabaseCalendarStore implements CalendarStore {
  constructor(private readonly supabase: SupabaseClient<Database>) {}

  async getFeedCreatedAt(): Promise<string | null> {
    const { data, error } = await this.supabase.from("calendar_feeds").select("created_at").maybeSingle();
    if (error) throw toDomainError(error);
    return data ? isoUtc(data.created_at) : null;
  }

  async regenerateFeedToken(source: ChangeSource): Promise<string> {
    const { data, error } = await this.supabase.rpc("regenerate_calendar_token", { change_source: source });
    if (error) throw toDomainError(error);
    return data;
  }
}
