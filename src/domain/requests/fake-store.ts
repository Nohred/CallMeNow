import type { ChangeSource } from "../availability/store";
import type { FakeCallStore } from "../calls/fake-store";
import type { NewCall } from "../calls/store";
import { DomainError } from "../errors";
import type { CallRequestRecord, CallRequestStore, MailMessage, Mailer, Recipient } from "./store";

/** In-memory request store for unit tests. Requests are seen from `viewer`'s side. */
export class FakeCallRequestStore implements CallRequestStore {
  requests: Array<CallRequestRecord & { by: string }> = [];
  log: Array<{ action: string; input: Record<string, unknown>; source: ChangeSource }> = [];
  viewer = "me";
  private seq = 0;

  constructor(
    private readonly people: { me: Omit<Recipient, "senderName">; partner: Omit<Recipient, "senderName"> },
    private readonly calls?: FakeCallStore,
    private readonly now: () => number = Date.now,
  ) {}

  private view(r: CallRequestRecord & { by: string }): CallRequestRecord {
    const { by, ...rest } = r;
    return structuredClone({ ...rest, requestedByMe: by === this.viewer });
  }

  private other(): Recipient {
    const [to, from] = this.viewer === "me" ? [this.people.partner, this.people.me] : [this.people.me, this.people.partner];
    return { ...to, senderName: from.name };
  }

  async listRequests(since: string) {
    return this.requests.filter((r) => r.startsAt >= since).map((r) => this.view(r));
  }

  async getRequest(id: string) {
    const r = this.requests.find((x) => x.id === id);
    return r ? this.view(r) : null;
  }

  async requestCall(request: NewCall & { note: string | null }, source: ChangeSource, logInput: Record<string, unknown>) {
    const id = `30000000-0000-4000-8000-${String(++this.seq).padStart(12, "0")}`;
    const at = new Date(this.now()).toISOString();
    this.requests.push({ ...request, id, status: "pending", requestedByMe: true, by: this.viewer, callId: null, createdAt: at, respondedAt: null });
    this.log.push({ action: "requestCall", input: { ...logInput, requestId: id }, source });
    return { id, recipient: this.other() };
  }

  async respond(id: string, response: "accept" | "decline", source: ChangeSource, logInput: Record<string, unknown>) {
    const r = this.requests.find((x) => x.id === id);
    if (!r || r.by === this.viewer) throw new DomainError("request_not_found");
    if (r.status !== "pending" || Date.parse(r.startsAt) <= this.now()) throw new DomainError("request_closed");
    let callId: string | null = null;
    if (response === "accept" && this.calls) {
      callId = (await this.calls.scheduleCall(r, source, {})).id;
    }
    r.status = response === "accept" ? "accepted" : "declined";
    r.callId = callId;
    r.respondedAt = new Date(this.now()).toISOString();
    this.log.push({ action: "respondToCallRequest", input: { ...logInput, requestId: id, callId }, source });
    return { status: r.status, callId, recipient: this.other() };
  }

  async cancel(id: string, source: ChangeSource, logInput: Record<string, unknown>) {
    const r = this.requests.find((x) => x.id === id);
    if (!r || r.by !== this.viewer || r.status !== "pending") throw new DomainError("request_not_found");
    r.status = "cancelled";
    this.log.push({ action: "cancelCallRequest", input: { ...logInput, requestId: id }, source });
  }
}

/** Records messages instead of sending them; `fail` makes every send throw. */
export class FakeMailer implements Mailer {
  sent: MailMessage[] = [];
  fail = false;
  async send(message: MailMessage) {
    if (this.fail) throw new Error("mail server down");
    this.sent.push(message);
  }
}
