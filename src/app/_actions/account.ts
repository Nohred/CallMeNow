"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  createInviteCode,
  deleteMyAccount,
  joinCouple,
  renameCouple,
  startCouple,
  updateMyProfile,
} from "@/domain/account/functions";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { errorState, type FormState } from "./state";

/*
 * Thin wrappers: read the form, build a context bound to the caller's own
 * session, and run the domain function. No business logic lives here.
 */

const text = (formData: FormData, name: string) => {
  const value = formData.get(name);
  return typeof value === "string" ? value : undefined;
};

export async function saveProfile(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const ctx = await getDomainContext();
    const result = await runDomainFunction(
      updateMyProfile,
      { displayName: text(formData, "displayName"), timeZone: text(formData, "timeZone") },
      ctx,
    );
    if (result.applied) refresh();
    return { status: "success", message: result.applied ? result.summary : "Saved." };
  } catch (error) {
    return errorState(error);
  }
}

export type InviteData = { code: string; expiresAt: string };

/** Starts a couple (if needed) and returns a fresh invite code, shown once. */
export async function startCoupleAndInvite(): Promise<FormState<InviteData>> {
  try {
    const ctx = await getDomainContext();
    await runDomainFunction(startCouple, {}, ctx);
    return await newInvite(ctx);
  } catch (error) {
    return errorState(error);
  }
}

export async function createNewInvite(): Promise<FormState<InviteData>> {
  try {
    return await newInvite(await getDomainContext());
  } catch (error) {
    return errorState(error);
  }
}

async function newInvite(ctx: Awaited<ReturnType<typeof getDomainContext>>): Promise<FormState<InviteData>> {
  const invite = await runDomainFunction(createInviteCode, {}, ctx);
  return {
    status: "success",
    message: invite.summary,
    data: { code: invite.code!, expiresAt: invite.expiresAt! },
  };
}

export async function joinWithCode(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const ctx = await getDomainContext();
    await runDomainFunction(joinCouple, { code: text(formData, "code") ?? "" }, ctx);
  } catch (error) {
    return errorState(error);
  }
  redirect("/home");
}

/** Step 1 of deleting: a dry run that says exactly what would go. */
export async function previewAccountDeletion(): Promise<FormState> {
  try {
    const result = await runDomainFunction(deleteMyAccount, { dryRun: true }, await getDomainContext());
    return { status: "success", message: result.summary };
  } catch (error) {
    return errorState(error);
  }
}

/** Step 2: the real thing, only after typing "delete". */
export async function confirmAccountDeletion(_prev: FormState, formData: FormData): Promise<FormState> {
  if (text(formData, "confirm")?.trim().toLowerCase() !== "delete") {
    return { status: "error", fieldErrors: { confirm: "Type delete to confirm." } };
  }
  try {
    await runDomainFunction(deleteMyAccount, {}, await getDomainContext());
  } catch (error) {
    return errorState(error);
  }
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/");
}

export async function saveCoupleName(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const result = await runDomainFunction(renameCouple, { name: text(formData, "coupleName") ?? "" }, await getDomainContext());
    if (result.applied) refresh();
    return { status: "success", message: result.summary };
  } catch (error) {
    return errorState(error);
  }
}
