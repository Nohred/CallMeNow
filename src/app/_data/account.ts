import "server-only";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { cache } from "react";
import { getMyAccount } from "@/domain/account/functions";
import { DomainError } from "@/domain/errors";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";

/**
 * The signed-in person's account for Server Components, once per request.
 * Signed out (or a deleted account with a stale cookie) → the sign-in page.
 */
export const loadAccount = cache(async () => {
  // Account data is per request and time-dependent (invite expiry): never part of a prerender.
  await connection();
  const ctx = await getDomainContext();
  if (!ctx.userId) redirect("/sign-in");
  try {
    return await runDomainFunction(getMyAccount, {}, ctx);
  } catch (error) {
    if (error instanceof DomainError && (error.code === "no_profile" || error.code === "not_signed_in")) {
      redirect("/sign-in");
    }
    throw error;
  }
});
