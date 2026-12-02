"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { FormState } from "./state";

/*
 * Passwordless sign-in with a 6-digit code typed in the app (magic links open
 * the wrong browser on an installed iOS PWA). Only allowlisted emails can sign
 * up; the database rejects everyone else (see the phase 2 migration).
 */

const EmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("Enter a valid email address.").max(254))
  .describe("Email address to send the sign-in code to.");

const CodeSchema = z
  .string()
  .transform((s) => s.replace(/\s/g, ""))
  .pipe(z.string().regex(/^\d{6}$/, "The code has 6 digits."))
  .describe("6-digit code from the email.");

type SignInData = { email: string };

export async function requestSignInCode(
  _prev: FormState<SignInData>,
  formData: FormData,
): Promise<FormState<SignInData>> {
  const email = EmailSchema.safeParse(formData.get("email") ?? "");
  if (!email.success) {
    return { status: "error", fieldErrors: { email: email.error.issues[0]!.message } };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: { shouldCreateUser: true },
  });
  if (error) {
    if (error.status === 429 || error.code?.includes("rate_limit")) {
      return { status: "error", message: "Too many codes requested. Wait a minute and try again." };
    }
    if (error.code === "signup_disabled" || /saving new user/i.test(error.message)) {
      // Not on the allowlist. Answer exactly as if a code was sent, so the form
      // never reveals which emails use CallMeNow. Logged server-side only.
      console.warn("Sign-in code requested for an email that is not allowlisted.");
      return { status: "success", data: { email: email.data } };
    }
    console.error("signInWithOtp failed:", error.code, error.status);
    return { status: "error", message: "We couldn't send a code right now. Please try again." };
  }

  return { status: "success", data: { email: email.data } };
}

export async function verifySignInCode(
  _prev: FormState<SignInData>,
  formData: FormData,
): Promise<FormState<SignInData>> {
  const email = EmailSchema.safeParse(formData.get("email") ?? "");
  if (!email.success) return { status: "error", message: "Start again with your email." };
  const keep = { data: { email: email.data } };

  const code = CodeSchema.safeParse(formData.get("code") ?? "");
  if (!code.success) {
    return { status: "error", fieldErrors: { code: code.error.issues[0]!.message }, ...keep };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: email.data, token: code.data, type: "email" });
  if (error) {
    if (error.status === 429) {
      return { status: "error", message: "Too many tries. Wait a minute and try again.", ...keep };
    }
    return { status: "error", fieldErrors: { code: "That code is wrong or has expired." }, ...keep };
  }

  redirect("/home");
}

export async function signOut(): Promise<void> {
  const supabase = await createClient();
  await supabase.auth.signOut({ scope: "local" });
  redirect("/sign-in");
}
