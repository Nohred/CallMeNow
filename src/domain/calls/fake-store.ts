import type { ChangeSource } from "../availability/store";
import type { CallRecord, CallStore, NewCall } from "./store";

/** In-memory CallStore for tests. */
export class FakeCallStore implements CallStore {
  calls: CallRecord[] = [];
  log: Array<{ action: string; input: Record<string, unknown>; source: ChangeSource }> = [];
  private seq = 0;

  async listCalls() {
    return structuredClone(this.calls.filter((c) => c.status === "scheduled"));
  }
  async getCall(id: string) {
    return structuredClone(this.calls.find((c) => c.id === id) ?? null);
  }
  async scheduleCall(call: NewCall, source: ChangeSource, input: Record<string, unknown>) {
    const id = `00000000-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    const record: CallRecord = {
      ...call,
      id,
      status: "scheduled",
      bookedByMe: true,
      createdAt: "2027-01-01T00:00:00.000Z",
      updatedAt: "2027-01-01T00:00:00.000Z",
    };
    this.calls.push(record);
    this.log.push({ action: "scheduleCall", input, source });
    return structuredClone(record);
  }
  async updateCall(
    id: string,
    patch: Partial<NewCall> & { status?: "cancelled" },
    action: "rescheduleCall" | "cancelCall",
    source: ChangeSource,
    input: Record<string, unknown>,
  ) {
    const call = this.calls.find((c) => c.id === id);
    if (!call) throw new Error("not found");
    Object.assign(call, patch, { bookedByMe: true, updatedAt: "2027-01-02T00:00:00.000Z" });
    this.log.push({ action, input, source });
    return structuredClone(call);
  }
}
