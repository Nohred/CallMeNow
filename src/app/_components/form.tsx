"use client";

import { cn } from "cn";
import { useId } from "react";
import { useFormStatus } from "react-dom";
import { buttonClass, inputClass, surfaceClass, type ButtonTone } from "./styles";

export { buttonClass, inputClass };

/*
 * Small form kit for the account screens. Touch targets are at least 44 px and
 * inputs use 16 px text so iOS Safari does not zoom in on focus.
 */

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: React.ReactNode;
  error?: string;
  children: (props: { id: string; "aria-invalid"?: true; "aria-describedby"?: string }) => React.ReactNode;
}) {
  const id = useId();
  const describedBy = [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(" ") || undefined;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-sm font-semibold">
        {label}
      </label>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-sm text-ink-muted">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/** Submit button that shows a pending label while its form's action runs. */
export function SubmitButton({
  children,
  pendingLabel,
  tone = "primary",
  className,
  ...props
}: React.ComponentProps<"button"> & { pendingLabel: string; tone?: ButtonTone }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending || props.disabled}
      aria-disabled={pending || props.disabled}
      className={buttonClass(tone, className)}
      {...props}
    >
      {pending ? pendingLabel : children}
    </button>
  );
}

/** Form-level message: polite live region so screen readers hear the result. */
export function FormMessage({ status, message }: { status: "idle" | "success" | "error"; message?: string }) {
  return (
    <p
      role={status === "error" ? "alert" : "status"}
      className={cn(
        "min-h-0 text-sm empty:hidden",
        status === "error" ? "font-medium text-destructive" : "font-medium text-both-700",
      )}
    >
      {status === "idle" ? "" : (message ?? "")}
    </p>
  );
}

/** White panel used to group a step or setting. */
export function Panel({
  title,
  description,
  children,
  className,
  ...props
}: Omit<React.ComponentProps<"section">, "title"> & { title: string; description?: React.ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className={cn(surfaceClass, "p-5 shadow-rest sm:p-7", className)}
      {...props}
    >
      <h2 id={id} className="text-[1.1875rem] leading-snug font-bold tracking-[-0.01em]">
        {title}
      </h2>
      {description && <div className="mt-1 max-w-[65ch] text-[0.9375rem] leading-relaxed text-ink-muted">{description}</div>}
      <div className="mt-5">{children}</div>
    </section>
  );
}
