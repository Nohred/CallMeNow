"use client";

import { useActionState, useState } from "react";
import { requestSignInCode, verifySignInCode } from "@/app/_actions/auth";
import { idle } from "@/app/_actions/state";
import { Field, FormMessage, SubmitButton, buttonClass, inputClass } from "@/app/_components/form";

export function SignInForm() {
  const [requested, requestAction] = useActionState(requestSignInCode, idle);
  const [verified, verifyAction] = useActionState(verifySignInCode, idle);
  const [editingEmail, setEditingEmail] = useState(false);

  const email = requested.status === "success" ? requested.data?.email : undefined;

  if (!email || editingEmail) {
    return (
      <form action={(fd) => { setEditingEmail(false); requestAction(fd); }} className="space-y-4" noValidate>
        <Field label="Email" error={requested.fieldErrors?.email}>
          {(props) => (
            <input
              {...props}
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoCapitalize="none"
              spellCheck={false}
              required
              defaultValue={email}
              placeholder="you@example.com"
              className={inputClass}
            />
          )}
        </Field>
        <FormMessage status={requested.status} message={requested.message} />
        <SubmitButton pendingLabel="Sending code…" className="w-full">
          Send me a code
        </SubmitButton>
      </form>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-[0.9375rem] leading-relaxed">
        If <strong className="font-semibold break-all">{email}</strong> can use CallMeNow, we sent it a 6-digit
        code. It works for 15 minutes. Nothing arrived? Check the address and spam folder.
      </p>
      <form action={verifyAction} className="space-y-4" noValidate>
        <input type="hidden" name="email" value={email} />
        <Field label="Code" error={verified.fieldErrors?.code}>
          {(props) => (
            <input
              {...props}
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={7}
              required
              autoFocus
              placeholder="123456"
              className={`${inputClass} text-center font-mono text-2xl tracking-[0.4em]`}
            />
          )}
        </Field>
        <FormMessage status={verified.status} message={verified.message} />
        <SubmitButton pendingLabel="Checking…" className="w-full">
          Sign in
        </SubmitButton>
      </form>
      <div className="flex flex-wrap gap-x-2">
        <form action={requestAction}>
          <input type="hidden" name="email" value={email} />
          <SubmitButton tone="quiet" pendingLabel="Sending…" className="px-2">
            Send a new code
          </SubmitButton>
        </form>
        <button type="button" onClick={() => setEditingEmail(true)} className={buttonClass("quiet", "px-2")}>
          Use a different email
        </button>
      </div>
    </div>
  );
}
