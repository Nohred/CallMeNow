import { DateTime } from "luxon";
import { beforeEach, describe, expect, it } from "vitest";
import type { AccountRecord, AccountStore } from "../account/store";
import { FakeAvailabilityStore } from "../availability/fake-store";
import { rulesToStored } from "../availability/grid";
import { FakeCallStore } from "../calls/fake-store";
import { createContext } from "../context";
import { runDomainFunction } from "../run";
import { MX, NL, everyDay } from "../time/test-helpers";
import { callAnswerEmail, callRequestEmail, escapeHtml } from "./email";
import { FakeCallRequestStore, FakeMailer } from "./fake-store";
import { cancelCallRequest, listCallRequests, requestCall, respondToCallRequest } from "./functions";

const NOW = DateTime.fromISO("2027-01-20T12:00:00Z");

const account = (me: string, meZone: string, partner: string, partnerZone: string) =>
  ({
    async getAccount() {
      return {
        me: { displayName: me, timeZone: meZone },
        partner: { displayName: partner, timeZone: partnerZone },
        couple: { name: null },
        pendingInviteExpiresAt: null,
      } as unknown as AccountRecord;
    },
  }) as unknown as AccountStore;

let calls: FakeCallStore;
let requests: FakeCallRequestStore;
let mailer: FakeMailer;
let availability: FakeAvailabilityStore;

// Ana (Mexico) asks; Ben (Netherlands) answers. Same stores, two points of view.
const asAna = () => {
  requests.viewer = "me";
  return createContext({ userId: "u-ana", now: () => NOW, calls, availability, requests, mailer, appUrl: "https://app.test", accounts: account("Ana", MX, "Ben", NL) });
};
const asBen = () => {
  requests.viewer = "partner";
  return createContext({ userId: "u-ben", now: () => NOW, calls, availability, requests, mailer, appUrl: "https://app.test", accounts: account("Ben", NL, "Ana", MX) });
};

beforeEach(() => {
  calls = new FakeCallStore();
  mailer = new FakeMailer();
  requests = new FakeCallRequestStore(
    { me: { email: "ana@example.test", name: "Ana" }, partner: { email: "ben@example.test", name: "Ben" } },
    calls,
    () => NOW.toMillis(),
  );
  availability = new FakeAvailabilityStore(
    { displayName: "Ana", timeZone: MX, rules: rulesToStored([...everyDay("09:00", "17:00", "free")], false), overrides: [] },
    { displayName: "Ben", timeZone: NL, rules: rulesToStored([...everyDay("18:00", "23:00", "free")], false), overrides: [] },
  );
});

const thursday = { date: "2027-01-21", time: "13:00", durationMinutes: 30 } as const;

describe("requestCall", () => {
  it("previews without saving or emailing", async () => {
    const preview = await runDomainFunction(requestCall, { ...thursday, dryRun: true }, asAna());
    expect(preview.applied).toBe(false);
    expect(preview.emailed).toBe(false);
    expect(preview.summary).toBe("Would email Ben asking for a call on Thu 21 Jan at 13:00 your time (20:00 for Ben), 30 min.");
    expect(preview.request).toMatchObject({ id: null, direction: "outgoing", status: "pending" });
    expect(requests.requests).toEqual([]);
    expect(mailer.sent).toEqual([]);
  });

  it("saves the request, logs it and emails the partner on both clocks", async () => {
    const result = await runDomainFunction(requestCall, { ...thursday, note: "  Movie night?  " }, asAna());
    expect(result.applied).toBe(true);
    expect(result.emailed).toBe(true);
    expect(result.summary).toBe("Asked Ben for a call on Thu 21 Jan at 13:00 your time (20:00 for Ben), 30 min. We emailed Ben.");
    expect(requests.requests[0]).toMatchObject({ startsAt: "2027-01-21T19:00:00Z", timeZone: MX, note: "Movie night?" });
    expect(requests.log[0]).toMatchObject({ action: "requestCall", input: { hasNote: true } });
    const mail = mailer.sent[0]!;
    expect(mail.to).toBe("ben@example.test");
    expect(mail.subject).toBe("Ana would like a call on Thu 21 Jan");
    expect(mail.text).toContain("Thursday 21 January, 20:00–20:30 in the Netherlands (your time)");
    expect(mail.text).toContain("Thursday 21 January, 13:00–13:30 in Mexico (Ana’s time)");
    expect(mail.text).toContain("“Movie night?”");
    expect(mail.text).toContain("https://app.test/home#requests");
    expect(mail.idempotencyKey).toBe(`request-${result.request.id}`);
  });

  it("still saves the request when the email fails", async () => {
    mailer.fail = true;
    const result = await runDomainFunction(requestCall, thursday, asAna());
    expect(result.applied).toBe(true);
    expect(result.emailed).toBe(false);
    expect(result.summary).toContain("Ben will see it in the app (the email couldn’t be sent).");
    expect(requests.requests).toHaveLength(1);
  });

  it("warns outside shared free time and rejects the past", async () => {
    const early = await runDomainFunction(requestCall, { ...thursday, time: "07:00", dryRun: true }, asAna());
    expect(early.warnings).toEqual(["outside_shared_free_time"]);
    await expect(runDomainFunction(requestCall, { ...thursday, date: "2027-01-19" }, asAna())).rejects.toMatchObject({ code: "in_the_past" });
  });

  it("rejects control characters in the note", async () => {
    await expect(runDomainFunction(requestCall, { ...thursday, note: "hi\r\nBcc: x" }, asAna())).rejects.toThrow(/Invalid input/);
  });
});

describe("answering a request", () => {
  it("Ben sees it, accepts it (books the call on Ana's clock) and Ana is told", async () => {
    const asked = await runDomainFunction(requestCall, { ...thursday, repeat: "weekly" }, asAna());
    const id = asked.request.id!;

    const listed = await runDomainFunction(listCallRequests, {}, asBen());
    expect(listed.requests).toEqual([expect.objectContaining({ id, direction: "incoming", status: "pending" })]);
    expect(listed.summary).toContain("1 waiting for your answer");

    const preview = await runDomainFunction(respondToCallRequest, { requestId: id, response: "accept", dryRun: true }, asBen());
    expect(preview.summary).toMatch(/^Would accept Ana’s request and book a weekly call on Thursdays at 20:00 your time \(13:00 for Ana\)/);
    expect(calls.calls).toEqual([]);

    const answer = await runDomainFunction(respondToCallRequest, { requestId: id, response: "accept" }, asBen());
    expect(answer.request).toMatchObject({ status: "accepted" });
    expect(answer.summary).toMatch(/^Booked a weekly call on Thursdays at 20:00 your time/);
    expect(answer.summary).toMatch(/We let Ana know\.$/);
    expect(calls.calls[0]).toMatchObject({ startsAt: "2027-01-21T19:00:00Z", recurrence: "weekly", timeZone: MX });
    const mail = mailer.sent.at(-1)!;
    expect(mail.to).toBe("ana@example.test");
    expect(mail.subject).toBe("Ben said yes: call on Thu 21 Jan is booked");

    await expect(runDomainFunction(respondToCallRequest, { requestId: id, response: "decline" }, asBen())).rejects.toMatchObject({
      code: "request_closed",
    });
  });

  it("the asker can't answer their own request, but can withdraw it", async () => {
    const asked = await runDomainFunction(requestCall, thursday, asAna());
    const id = asked.request.id!;
    await expect(runDomainFunction(respondToCallRequest, { requestId: id, response: "accept" }, asAna())).rejects.toMatchObject({
      code: "request_not_found",
    });
    const withdrawn = await runDomainFunction(cancelCallRequest, { requestId: id }, asAna());
    expect(withdrawn.summary).toBe("Withdrew your request for a call on Thu 21 Jan at 13:00 your time (20:00 for Ben), 30 min.");
    expect((await runDomainFunction(listCallRequests, {}, asBen())).requests).toEqual([]);
  });

  it("a pending request whose time has passed shows as expired", async () => {
    await runDomainFunction(requestCall, { ...thursday, date: "2027-01-20", time: "06:30" }, asAna()); // 12:30Z, 30 min after NOW
    const later = createContext({ ...asBen(), now: () => NOW.plus({ hours: 1 }) });
    const listed = await runDomainFunction(listCallRequests, {}, later);
    expect(listed.requests[0]).toMatchObject({ status: "expired" });
  });
});

describe("emails", () => {
  it("escapes names and notes in HTML", () => {
    expect(escapeHtml(`<b>"Ana" & 'Ben'</b>`)).toBe("&lt;b&gt;&quot;Ana&quot; &amp; &#39;Ben&#39;&lt;/b&gt;");
    const mail = callRequestEmail({
      from: { name: "<script>", timeZone: MX },
      to: { name: "Ben", timeZone: NL },
      call: { startsAt: "2027-01-21T19:00:00Z", durationMin: 30, recurrence: "none", timeZone: MX },
      note: "<img src=x>",
      appUrl: "https://app.test",
    });
    expect(mail.html).not.toContain("<script>");
    expect(mail.html).not.toContain("<img");
    expect(mail.html).toContain("&lt;img src=x&gt;");
  });

  it("a decline points back to Home to find another time", () => {
    const mail = callAnswerEmail({
      from: { name: "Ben", timeZone: NL },
      to: { name: "Ana", timeZone: MX },
      call: { startsAt: "2027-01-21T19:00:00Z", durationMin: 30, recurrence: "none", timeZone: MX },
      accepted: false,
      appUrl: "https://app.test",
    });
    expect(mail.subject).toBe("Ben can’t make the call on Thu 21 Jan");
    expect(mail.text).toContain("Find another time: https://app.test/home");
  });
});
