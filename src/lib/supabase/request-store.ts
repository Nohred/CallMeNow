import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { ChangeSource } from "@/domain/availability/store";
import type { NewCall } from "@/domain/calls/store";
import { DomainError } from "@/domain/errors";
import type { CallRequestRecord, CallRequestStore } from "@/domain/requests/store";
import { toDomainError } from "./account-store";
import type { Database } from "./database.types";

type RequestRow = Database["public"]["Tables"]["call_requests"]["Row"];
const json = (value: unknown) => JSON.parse(JSON.stringify(value));
const isoUtc = (value: string) => new Date(value).toISOString().replace(".000Z", "Z");

/** CallRequestStore on the caller's own session; writes go through the request RPCs. */
export class SupabaseCallRequestStore implements CallRequestStore {
  constructor(
    private readonly supabase: SupabaseClient<Database>,
    private readonly userId: string,
  ) {}

  private toRecord(row: RequestRow): CallRequestRecord {
    return {
      id: row.id,
      startsAt: isoUtc(row.starts_at),
      durationMin: row.duration_min,
      recurrence: row.recurrence,
      timeZone: row.time_zone,
      note: row.note,
      status: row.status,
      requestedByMe: row.requested_by === this.userId,
      callId: row.call_id,
      createdAt: isoUtc(row.created_at),
      respondedAt: row.responded_at ? isoUtc(row.responded_at) : null,
    };
  }

  async listRequests(since: string): Promise<CallRequestRecord[]> {
    const { data, error } = await this.supabase
      .from("call_requests")
      .select("*")
      .gte("starts_at", since)
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) throw toDomainError(error);
    return data.map((row) => this.toRecord(row));
  }

  async getRequest(id: string): Promise<CallRequestRecord | null> {
    const { data, error } = await this.supabase.from("call_requests").select("*").eq("id", id).maybeSingle();
    if (error) throw toDomainError(error);
    return data ? this.toRecord(data) : null;
  }

  async requestCall(request: NewCall & { note: string | null }, source: ChangeSource, logInput: Record<string, unknown>) {
    const { data, error } = await this.supabase
      .rpc("request_call", {
        starts_at: request.startsAt,
        duration_min: request.durationMin,
        recurrence: request.recurrence,
        time_zone: request.timeZone,
        note: request.note ?? "",
        change_source: source,
        change_input: json(logInput),
      })
      .single();
    if (error) throw toDomainError(error);
    if (!data) throw new DomainError("unexpected");
    return {
      id: data.request_id,
      recipient: { email: data.recipient_email, name: data.recipient_name, senderName: data.requester_name },
    };
  }

  async respond(id: string, response: "accept" | "decline", source: ChangeSource, logInput: Record<string, unknown>) {
    const { data, error } = await this.supabase
      .rpc("respond_call_request", { request_id: id, response, change_source: source, change_input: json(logInput) })
      .single();
    if (error) throw toDomainError(error);
    if (!data) throw new DomainError("unexpected");
    return {
      status: data.status,
      callId: data.call_id ?? null,
      recipient: { email: data.recipient_email, name: data.recipient_name, senderName: data.responder_name },
    };
  }

  async cancel(id: string, source: ChangeSource, logInput: Record<string, unknown>) {
    const { error } = await this.supabase.rpc("cancel_call_request", { request_id: id, change_source: source, change_input: json(logInput) });
    if (error) throw toDomainError(error);
  }
}
