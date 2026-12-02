import { beforeEach, describe, expect, it } from "vitest";
import { createContext } from "../context";
import { DomainError } from "../errors";
import { DomainValidationError, runDomainFunction } from "../run";
import {
  createInviteCode,
  deleteMyAccount,
  getMyAccount,
  joinCouple,
  startCouple,
  updateMyProfile,
} from "./functions";
import { formatInviteCode, isWellFormedInviteCode, normalizeInviteCode } from "./invite-code";
import type { AccountRecord, AccountStore } from "./store";

const CODE = "0123456789ABCDEFGHJKMNPQRS";

/** In-memory AccountStore that records every write. */
class FakeStore implements AccountStore {
  writes: string[] = [];
  log: Array<{ action: string; input: Record<string, unknown>; source: string }> = [];
  constructor(public account: AccountRecord | null) {}

  async getAccount() {
    return this.account && structuredClone(this.account);
  }
  async updateProfile(patch: Partial<AccountRecord["me"]>) {
    this.writes.push("updateProfile");
    this.account!.me = { ...this.account!.me, ...patch };
  }
  async createCouple(name: string | null) {
    this.writes.push("createCouple");
    this.account!.couple = { name };
  }
  async renameCouple(name: string | null) {
    this.writes.push("renameCouple");
    this.account!.couple = { ...this.account!.couple, name };
  }
  async createInvite() {
    this.writes.push("createInvite");
    this.account!.pendingInviteExpiresAt = "2027-01-02T12:00:00.000Z";
    return { code: CODE, expiresAt: "2027-01-02T12:00:00.000Z" };
  }
  async redeemInvite(code: string) {
    this.writes.push(`redeemInvite:${code}`);
    if (code !== CODE) throw new DomainError("invite_invalid");
    this.account!.couple = { name: null };
    this.account!.partner = { displayName: "Ana", timeZone: "America/Mexico_City" };
  }
  async deleteAccount() {
    this.writes.push("deleteAccount");
    this.account = null;
  }
  async logChange(action: string, input: Record<string, unknown>, source: "ui" | "assistant") {
    this.log.push({ action, input, source });
  }
}

const solo = (): AccountRecord => ({
  me: { displayName: "Ben", timeZone: "Europe/Amsterdam" },
  partner: null,
  couple: null,
  pendingInviteExpiresAt: null,
});

const waiting = (): AccountRecord => ({ ...solo(), couple: { name: null } });

const paired = (): AccountRecord => ({
  ...solo(),
  couple: { name: "A & B" },
  partner: { displayName: "Ana", timeZone: "America/Mexico_City" },
});

let store: FakeStore;
const ctx = (source: "ui" | "assistant" = "ui") => createContext({ userId: "u-ben", accounts: store, source });

beforeEach(() => {
  store = new FakeStore(solo());
});

describe("invite codes", () => {
  it("forgives separators, case and look-alike letters, like the SQL normalizer", () => {
    expect(normalizeInviteCode("abcde-fghjk mnpqr")).toBe("ABCDEFGHJKMNPQR");
    expect(normalizeInviteCode("oil-OIL")).toBe("011011");
    expect(isWellFormedInviteCode(formatInviteCode(CODE).toLowerCase())).toBe(true);
  });

  it("rejects codes of the wrong length or with letters outside Crockford base32", () => {
    expect(isWellFormedInviteCode(CODE.slice(1))).toBe(false);
    expect(isWellFormedInviteCode(`${CODE.slice(1)}U`)).toBe(false);
    expect(isWellFormedInviteCode("")).toBe(false);
  });

  it("formats in groups that read back to the same code", () => {
    const formatted = formatInviteCode(CODE);
    expect(formatted).toBe("01234-56789-ABCDE-FGHJK-MNPQRS");
    expect(normalizeInviteCode(formatted)).toBe(CODE);
  });
});

describe("account functions require a signed-in caller", () => {
  it("throws not_signed_in without a user or store", async () => {
    const anonymous = createContext();
    await expect(runDomainFunction(getMyAccount, {}, anonymous)).rejects.toMatchObject({
      code: "not_signed_in",
    });
  });

  it("throws no_profile when the profile is missing", async () => {
    store.account = null;
    await expect(runDomainFunction(getMyAccount, {}, ctx())).rejects.toMatchObject({ code: "no_profile" });
  });
});

describe("getMyAccount", () => {
  it("reports each pairing state", async () => {
    expect((await runDomainFunction(getMyAccount, {}, ctx())).pairing).toBe("solo");
    store.account = waiting();
    expect((await runDomainFunction(getMyAccount, {}, ctx())).pairing).toBe("waiting_for_partner");
    store.account = paired();
    const result = await runDomainFunction(getMyAccount, {}, ctx());
    expect(result).toMatchObject({ pairing: "paired", coupleName: "A & B", partner: { displayName: "Ana" } });
    expect(result.summary).toBe(
      "You are Ben (Europe/Amsterdam), paired with Ana (America/Mexico_City).",
    );
  });
});

describe("updateMyProfile", () => {
  it("previews a time zone change without saving it", async () => {
    const result = await runDomainFunction(
      updateMyProfile,
      { timeZone: "America/Mexico_City", dryRun: true },
      ctx(),
    );
    expect(result).toEqual({
      me: { displayName: "Ben", timeZone: "America/Mexico_City" },
      changed: ["timeZone"],
      applied: false,
      summary: "Would change your time zone from Europe/Amsterdam to America/Mexico_City.",
    });
    expect(store.writes).toEqual([]);
    expect(store.log).toEqual([]);
  });

  it("saves only the fields that change and logs them with the source", async () => {
    const result = await runDomainFunction(
      updateMyProfile,
      { displayName: "  Benji ", timeZone: "Europe/Amsterdam" },
      ctx("assistant"),
    );
    expect(result.changed).toEqual(["displayName"]);
    expect(result.summary).toBe("Changed your name from Ben to Benji.");
    expect(store.account!.me.displayName).toBe("Benji");
    expect(store.log).toEqual([{ action: "updateMyProfile", input: { displayName: "Benji" }, source: "assistant" }]);
  });

  it("does nothing when the values are the same", async () => {
    const result = await runDomainFunction(updateMyProfile, { displayName: "Ben" }, ctx());
    expect(result).toMatchObject({ applied: false, changed: [] });
    expect(store.writes).toEqual([]);
  });

  it("rejects invalid zones, empty names and empty input", async () => {
    await expect(runDomainFunction(updateMyProfile, { timeZone: "UTC+3" }, ctx())).rejects.toBeInstanceOf(
      DomainValidationError,
    );
    await expect(runDomainFunction(updateMyProfile, { displayName: "   " }, ctx())).rejects.toBeInstanceOf(
      DomainValidationError,
    );
    await expect(runDomainFunction(updateMyProfile, {}, ctx())).rejects.toMatchObject({ code: "invalid_input" });
  });
});

describe("pairing flow", () => {
  it("starts a couple, then creates an invite code shown once", async () => {
    const preview = await runDomainFunction(startCouple, { dryRun: true }, ctx());
    expect(preview.applied).toBe(false);
    expect(store.writes).toEqual([]);

    const started = await runDomainFunction(startCouple, { name: "Ana & Ben" }, ctx());
    expect(started.summary).toBe("Started a new couple called Ana & Ben. Next, invite your partner with a code.");

    const invitePreview = await runDomainFunction(createInviteCode, { dryRun: true }, ctx());
    expect(invitePreview).toMatchObject({ code: null, expiresAt: null, replacesEarlierCode: false });

    const invite = await runDomainFunction(createInviteCode, {}, ctx());
    expect(invite.code).toBe("01234-56789-ABCDE-FGHJK-MNPQRS");
    expect(invite.replacesEarlierCode).toBe(false);

    const again = await runDomainFunction(createInviteCode, { dryRun: true }, ctx());
    expect(again.replacesEarlierCode).toBe(true);
    expect(again.summary).toContain("The earlier code stops working.");

    expect(store.writes).toEqual(["createCouple", "createInvite"]);
    // The plain code never goes into the change log.
    expect(JSON.stringify(store.log)).not.toContain(CODE);
  });

  it("refuses to start a second couple or to invite without one", async () => {
    await expect(runDomainFunction(createInviteCode, {}, ctx())).rejects.toMatchObject({ code: "no_couple" });
    store.account = waiting();
    await expect(runDomainFunction(startCouple, {}, ctx())).rejects.toMatchObject({ code: "already_paired" });
    store.account = paired();
    await expect(runDomainFunction(createInviteCode, {}, ctx())).rejects.toMatchObject({ code: "couple_full" });
  });

  it("joins with a code typed loosely, and reports the partner", async () => {
    const preview = await runDomainFunction(joinCouple, { code: "01234 56789 abcde fghjk mnpqrs", dryRun: true }, ctx());
    expect(preview).toMatchObject({ applied: false, partner: null });
    expect(store.writes).toEqual([]);

    const joined = await runDomainFunction(joinCouple, { code: "01234-56789-abcde-fghjk-mnpqrs" }, ctx());
    expect(joined).toMatchObject({ applied: true, summary: "You joined Ana's couple." });
    expect(store.writes).toEqual([`redeemInvite:${CODE}`]);
  });

  it("rejects malformed codes before touching the store, and passes on store errors", async () => {
    await expect(runDomainFunction(joinCouple, { code: "HELLO" }, ctx())).rejects.toBeInstanceOf(
      DomainValidationError,
    );
    expect(store.writes).toEqual([]);
    await expect(runDomainFunction(joinCouple, { code: "Z".repeat(26) }, ctx())).rejects.toMatchObject({
      code: "invite_invalid",
    });
  });
});

describe("deleteMyAccount", () => {
  it("previews first, mentioning that the partner keeps their data", async () => {
    store.account = paired();
    const preview = await runDomainFunction(deleteMyAccount, { dryRun: true }, ctx());
    expect(preview).toMatchObject({ applied: false, partnerKeepsData: true });
    expect(preview.summary).toContain("Ana keeps their own data.");
    expect(store.writes).toEqual([]);

    const done = await runDomainFunction(deleteMyAccount, {}, ctx());
    expect(done.applied).toBe(true);
    expect(store.writes).toEqual(["deleteAccount"]);
  });
});
