import { z } from "zod";
import { requireCalendar } from "../context";
import { defineReadFunction, defineWriteFunction } from "../define";
import { UtcInstantSchema } from "../schemas";

/*
 * The per-user calendar subscription link. The token is a 256-bit secret;
 * only its SHA-256 is stored, so the link can be shown exactly once.
 */

export const getCalendarFeed = defineReadFunction({
  name: "getCalendarFeed",
  description:
    "Says whether the signed-in person has a calendar subscription link, and when it was created. The link itself is only shown once, when it is created.",
  input: z.object({}).describe("No input: always the signed-in person."),
  output: z.object({
    exists: z.boolean().describe("True if a subscription link exists."),
    createdAt: UtcInstantSchema.nullable().describe("When the current link was created (UTC), or null."),
  }),
  async handler(_input, ctx) {
    const createdAt = await requireCalendar(ctx).getFeedCreatedAt();
    return {
      exists: createdAt !== null,
      createdAt,
      summary: createdAt ? "You have a calendar subscription link." : "You have no calendar subscription link yet.",
    };
  },
});

export const regenerateCalendarFeed = defineWriteFunction({
  name: "regenerateCalendarFeed",
  description:
    "Creates a new calendar subscription link for the signed-in person. Any earlier link stops working. The secret token is returned once and never stored in plain text.",
  input: z.object({}).describe("No other input."),
  output: z.object({
    token: z
      .string()
      .nullable()
      .describe("The new secret token (64 hex characters), or null in a preview. Treat it like a password."),
    replacesExisting: z.boolean().describe("True if an earlier link stops working."),
  }),
  async handler({ dryRun }, ctx) {
    const store = requireCalendar(ctx);
    const existing = (await store.getFeedCreatedAt()) !== null;
    const token = dryRun ? null : await store.regenerateFeedToken(ctx.source);
    const replaced = existing ? " The old link stops working." : "";
    return {
      token,
      replacesExisting: existing,
      applied: !dryRun,
      summary: `${dryRun ? "Would create" : "Created"} a new calendar link.${replaced}`,
    };
  },
});
