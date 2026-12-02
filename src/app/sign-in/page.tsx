import type { Metadata } from "next";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · CallMeNow" };

export default function SignInPage() {
  return (
    <section className="pt-8">
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em]">Sign in</h1>
      <p className="mt-2 mb-7 text-[0.9375rem] leading-relaxed text-ink-muted">
        No passwords. Enter your email and we’ll send you a code. CallMeNow is invite-only: just the two of you.
      </p>
      <SignInForm />
    </section>
  );
}
