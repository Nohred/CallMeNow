import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { surfaceClass } from "@/app/_components/styles";
import { SignInForm } from "./sign-in-form";

export const metadata: Metadata = { title: "Sign in · CallMeNow" };

export default function SignInPage() {
  return (
    <PageShell>
      <PageTitle
        title="Sign in"
        lead="No passwords. Enter your email and we’ll send you a code. CallMeNow is invite-only: just the two of you."
      />
      <div className={`${surfaceClass} p-5 shadow-rest sm:p-7`}>
        <SignInForm />
      </div>
    </PageShell>
  );
}
