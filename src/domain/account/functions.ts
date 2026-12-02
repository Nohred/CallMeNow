import { z } from "zod";
import { requireAccounts } from "../context";
import { defineReadFunction, defineWriteFunction } from "../define";
import { DomainError } from "../errors";
import { IanaTimeZoneSchema, UtcInstantSchema } from "../schemas";
import { formatInviteCode, isWellFormedInviteCode, normalizeInviteCode } from "./invite-code";
import type { AccountRecord, AccountStore } from "./store";

/*
 * Account and pairing functions. They always act as the signed-in caller: the
 * store is bound to that user's own session, so nobody can act on someone else.
 */

// ─── Shared schemas ──────────────────────────────────────────────────────────

export const DisplayNameSchema = z
  .string()
  .trim()
  .min(1, "Enter a name.")
  .max(60, "Use 60 characters or fewer.")
  .refine((name) => !/[\u0000-\u001f\u007f]/.test(name), "Use letters, numbers and punctuation only.")
  .describe("Name shown to the partner, e.g. \"Ana\".");

const PersonSchema = z
  .object({
    displayName: z.string().describe("The person's display name."),
    timeZone: IanaTimeZoneSchema,
  })
  .describe("A person in the couple.");

export const PairingStateSchema = z
  .enum(["solo", "waiting_for_partner", "paired"])
  .describe(
    "\"solo\": not in a couple yet. \"waiting_for_partner\": started a couple, partner has not joined. \"paired\": both members are in.",
  );

export type PairingState = z.infer<typeof PairingStateSchema>;

function pairingState(account: AccountRecord): PairingState {
  if (!account.couple) return "solo";
  return account.partner ? "paired" : "waiting_for_partner";
}

async function loadAccount(store: AccountStore): Promise<AccountRecord> {
  const account = await store.getAccount();
  if (!account) throw new DomainError("no_profile");
  return account;
}

// ─── getMyAccount ────────────────────────────────────────────────────────────

export const getMyAccount = defineReadFunction({
  name: "getMyAccount",
  description:
    "Returns the signed-in person's profile (name, time zone), their partner's profile if paired, and the pairing state. Use it to learn whose clock to show times in.",
  input: z.object({}).describe("No input: always the signed-in person."),
  output: z.object({
    me: PersonSchema.describe("The signed-in person."),
    partner: PersonSchema.nullable().describe("The partner, or null if nobody has joined yet."),
    pairing: PairingStateSchema,
    coupleName: z.string().nullable().describe("Optional name of the couple."),
    coupleSince: UtcInstantSchema.nullable().describe("When the couple was started (UTC), or null without a couple."),
    pendingInviteExpiresAt: UtcInstantSchema.nullable().describe(
      "When the current unused invite code expires (UTC), or null if there is none.",
    ),
  }),
  async handler(_input, ctx) {
    const account = await loadAccount(requireAccounts(ctx));
    const pairing = pairingState(account);
    const summary =
      pairing === "paired"
        ? `You are ${account.me.displayName} (${account.me.timeZone}), paired with ${account.partner!.displayName} (${account.partner!.timeZone}).`
        : pairing === "waiting_for_partner"
          ? `You are ${account.me.displayName} (${account.me.timeZone}); your partner has not joined yet.`
          : `You are ${account.me.displayName} (${account.me.timeZone}) and not part of a couple yet.`;
    return {
      me: account.me,
      partner: account.partner,
      pairing,
      coupleName: account.couple?.name ?? null,
      coupleSince: account.couple?.createdAt ?? null,
      pendingInviteExpiresAt:
        account.couple && account.pendingInviteExpiresAt ? account.pendingInviteExpiresAt : null,
      summary,
    };
  },
});

// ─── updateMyProfile ─────────────────────────────────────────────────────────

export const updateMyProfile = defineWriteFunction({
  name: "updateMyProfile",
  description:
    "Changes the signed-in person's display name and/or IANA time zone (e.g. when they travel). Their typical week stays in local time, so it follows them to the new zone.",
  input: z
    .object({
      displayName: DisplayNameSchema.optional(),
      timeZone: IanaTimeZoneSchema.optional().describe(
        "New IANA time zone, e.g. \"Europe/Amsterdam\". Omit to keep the current one.",
      ),
    })
    .describe("Fields to change; omitted fields stay as they are. Give at least one."),
  output: z.object({
    me: PersonSchema.describe("The profile after the change (or as it would be, for a preview)."),
    changed: z
      .array(z.enum(["displayName", "timeZone"]).describe("Name of a field that changes."))
      .describe("Fields whose value actually changes."),
  }),
  async handler({ displayName, timeZone, dryRun }, ctx) {
    if (displayName === undefined && timeZone === undefined) {
      throw new DomainError("invalid_input", "Give a new name or time zone.");
    }
    const store = requireAccounts(ctx);
    const before = (await loadAccount(store)).me;
    const after = { displayName: displayName ?? before.displayName, timeZone: timeZone ?? before.timeZone };
    const changed = (["displayName", "timeZone"] as const).filter((k) => after[k] !== before[k]);

    const parts: string[] = [];
    if (changed.includes("displayName")) parts.push(`name from ${before.displayName} to ${after.displayName}`);
    if (changed.includes("timeZone")) parts.push(`time zone from ${before.timeZone} to ${after.timeZone}`);

    if (changed.length === 0) {
      return { me: before, changed, applied: false, summary: "Nothing changes: your profile already looks like that." };
    }
    if (!dryRun) {
      const patch = Object.fromEntries(changed.map((k) => [k, after[k]]));
      await store.updateProfile(patch);
      await store.logChange("updateMyProfile", patch, ctx.source);
    }
    return {
      me: after,
      changed,
      applied: !dryRun,
      summary: `${dryRun ? "Would change" : "Changed"} your ${parts.join(" and ")}.`,
    };
  },
});

// ─── startCouple ─────────────────────────────────────────────────────────────

export const startCouple = defineWriteFunction({
  name: "startCouple",
  description:
    "Starts a new couple with the signed-in person as its first member. Afterwards, create an invite code for the partner. Fails if they are already in a couple.",
  input: z.object({
    name: z
      .string()
      .trim()
      .max(80, "Use 80 characters or fewer.")
      .optional()
      .describe("Optional name for the couple, e.g. \"Ana & Ben\"."),
  }),
  output: z.object({
    coupleName: z.string().nullable().describe("Name of the new couple, if one was given."),
  }),
  async handler({ name, dryRun }, ctx) {
    const store = requireAccounts(ctx);
    const account = await loadAccount(store);
    if (account.couple) throw new DomainError("already_paired");

    const coupleName = name ? name : null;
    if (!dryRun) {
      await store.createCouple(coupleName);
      await store.logChange("startCouple", { name: coupleName }, ctx.source);
    }
    return {
      coupleName,
      applied: !dryRun,
      summary: `${dryRun ? "Would start" : "Started"} a new couple${coupleName ? ` called ${coupleName}` : ""}. Next, invite your partner with a code.`,
    };
  },
});

// ─── createInviteCode ────────────────────────────────────────────────────────

export const createInviteCode = defineWriteFunction({
  name: "createInviteCode",
  description:
    "Creates a single-use invite code (valid 24 hours) for the partner to join the signed-in person's couple. Any earlier unused code stops working. The code is only shown once.",
  input: z.object({}).describe("No input besides dryRun."),
  output: z.object({
    code: z
      .string()
      .nullable()
      .describe("The new code, formatted in groups for reading. Null in a preview: no code is created."),
    expiresAt: UtcInstantSchema.nullable().describe("When the code stops working (UTC). Null in a preview."),
    replacesEarlierCode: z.boolean().describe("True if an earlier unused code is revoked by this one."),
  }),
  async handler({ dryRun }, ctx) {
    const store = requireAccounts(ctx);
    const account = await loadAccount(store);
    if (!account.couple) throw new DomainError("no_couple");
    if (account.partner) throw new DomainError("couple_full", "Your partner has already joined.");

    const replacesEarlierCode = account.pendingInviteExpiresAt !== null;
    const revoke = replacesEarlierCode ? " The earlier code stops working." : "";
    if (dryRun) {
      return {
        code: null,
        expiresAt: null,
        replacesEarlierCode,
        applied: false,
        summary: `Would create a new invite code, valid for 24 hours.${revoke}`,
      };
    }
    const invite = await store.createInvite();
    await store.logChange("createInviteCode", {}, ctx.source);
    return {
      code: formatInviteCode(invite.code),
      expiresAt: invite.expiresAt,
      replacesEarlierCode,
      applied: true,
      summary: `Created an invite code, valid for 24 hours.${revoke}`,
    };
  },
});

// ─── joinCouple ──────────────────────────────────────────────────────────────

export const joinCouple = defineWriteFunction({
  name: "joinCouple",
  description:
    "Joins the partner's couple with the single-use invite code they shared. A preview only checks the code's shape; the code itself is checked when the change is applied.",
  input: z.object({
    code: z
      .string()
      .max(64)
      .refine(isWellFormedInviteCode, "An invite code has 26 letters and digits.")
      .describe("Invite code from the partner. Spaces, dashes and letter case do not matter."),
  }),
  output: z.object({
    partner: PersonSchema.nullable().describe("The partner joined, or null in a preview."),
  }),
  async handler({ code, dryRun }, ctx) {
    const store = requireAccounts(ctx);
    const account = await loadAccount(store);
    if (account.couple) throw new DomainError("already_paired");

    if (dryRun) {
      return {
        partner: null,
        applied: false,
        summary: "Would join your partner's couple with this code.",
      };
    }
    await store.redeemInvite(normalizeInviteCode(code));
    await store.logChange("joinCouple", {}, ctx.source);
    const partner = (await loadAccount(store)).partner;
    return {
      partner,
      applied: true,
      summary: partner ? `You joined ${partner.displayName}'s couple.` : "You joined the couple.",
    };
  },
});

// ─── deleteMyAccount ─────────────────────────────────────────────────────────

export const deleteMyAccount = defineWriteFunction({
  name: "deleteMyAccount",
  description:
    "Permanently deletes the signed-in person's account and everything they own: profile, typical week, exceptions, calls they booked and change history. The partner keeps their own data. Cannot be undone; always preview first.",
  input: z.object({}).describe("No input besides dryRun."),
  output: z.object({
    partnerKeepsData: z.boolean().describe("True if a partner exists and keeps their own data."),
  }),
  async handler({ dryRun }, ctx) {
    const store = requireAccounts(ctx);
    const account = await loadAccount(store);
    const partner = account.partner;
    const keeps = partner ? ` ${partner.displayName} keeps their own data.` : "";
    if (!dryRun) await store.deleteAccount();
    return {
      partnerKeepsData: partner !== null,
      applied: !dryRun,
      summary: `${dryRun ? "Would permanently delete" : "Deleted"} your account, profile, typical week, exceptions and the calls you booked.${keeps}`,
    };
  },
});

// ─── renameCouple ────────────────────────────────────────────────────────────

export const renameCouple = defineWriteFunction({
  name: "renameCouple",
  description: "Gives the couple a name shown at the top of Home (e.g. \"Ana & Ben\"), or clears it.",
  input: z.object({
    name: z
      .string()
      .trim()
      .max(80, "Use 80 characters or fewer.")
      .refine((n) => !/[\u0000-\u001f\u007f]/.test(n), "Use letters, numbers and punctuation only.")
      .describe("New couple name; an empty string clears it."),
  }),
  output: z.object({
    coupleName: z.string().nullable().describe("The couple's name afterwards, or null when cleared."),
  }),
  async handler({ name, dryRun }, ctx) {
    const store = requireAccounts(ctx);
    const account = await loadAccount(store);
    if (!account.couple) throw new DomainError("no_couple");
    const next = name ? name : null;
    const before = account.couple.name;
    if (next === before) {
      return { coupleName: before, applied: false, summary: "Nothing changes: that is already your couple’s name." };
    }
    if (!dryRun) {
      await store.renameCouple(next);
      await store.logChange("renameCouple", { name: next }, ctx.source);
    }
    const verb = dryRun ? "Would" : "";
    const text = next ? `${dryRun ? "Would call" : "Called"} your couple “${next}”` : `${verb ? "Would remove" : "Removed"} your couple’s name`;
    return { coupleName: next, applied: !dryRun, summary: `${text}.` };
  },
});
