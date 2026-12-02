"use client";

import { useActionState } from "react";
import { saveCoupleName } from "@/app/_actions/account";
import { Field, FormMessage, SubmitButton, inputClass } from "@/app/_components/form";

import { idle } from "@/app/_actions/state";

/** Optional name for the two of you, shown at the top of Home. */
export function CoupleNameForm({ name, placeholder }: { name: string | null; placeholder: string }) {
  const [state, action] = useActionState(saveCoupleName, idle);
  return (
    <form action={action} className="space-y-3" noValidate>
      <Field label="Couple name" hint="Shown at the top of Home. Leave it empty to use your two names.">
        {(props) => (
          <input {...props} name="coupleName" defaultValue={name ?? ""} placeholder={placeholder} maxLength={80} className={inputClass} />
        )}
      </Field>
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton pendingLabel="Saving…" className="w-full sm:w-auto">
        Save name
      </SubmitButton>
    </form>
  );
}
