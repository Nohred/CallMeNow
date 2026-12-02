"use client";

import { useActionState } from "react";
import { confirmAccountDeletion, previewAccountDeletion } from "@/app/_actions/account";
import { signOut } from "@/app/_actions/auth";
import { idle } from "@/app/_actions/state";
import { Field, FormMessage, SubmitButton, inputClass } from "@/app/_components/form";

export function SignOutButton() {
  return (
    <form action={signOut}>
      <SubmitButton tone="secondary" pendingLabel="Signing out…" className="w-full">
        Sign out
      </SubmitButton>
    </form>
  );
}

/** Two steps: a dry-run preview of what goes, then typing "delete" to confirm. */
export function DeleteAccount() {
  const [preview, previewAction] = useActionState(previewAccountDeletion, idle);
  const [result, deleteAction] = useActionState(confirmAccountDeletion, idle);

  if (preview.status !== "success") {
    return (
      <form action={previewAction} className="space-y-3">
        <FormMessage status={preview.status} message={preview.message} />
        <SubmitButton tone="secondary" pendingLabel="Checking…" className="w-full text-destructive">
          Delete my account…
        </SubmitButton>
      </form>
    );
  }

  return (
    <form action={deleteAction} className="space-y-4" noValidate>
      <p className="rounded-control bg-destructive/8 px-4 py-3 text-[0.9375rem] leading-relaxed" data-testid="delete-preview">
        {preview.message} This can’t be undone.
      </p>
      <Field label="Type delete to confirm" error={result.fieldErrors?.confirm}>
        {(props) => (
          <input {...props} name="confirm" autoComplete="off" autoCapitalize="none" spellCheck={false} className={inputClass} />
        )}
      </Field>
      <FormMessage status={result.status} message={result.fieldErrors ? undefined : result.message} />
      <SubmitButton tone="danger" pendingLabel="Deleting…" className="w-full">
        Delete everything
      </SubmitButton>
    </form>
  );
}
