import { DomainError } from "@/domain/errors";
import { DomainValidationError } from "@/domain/run";

/** What every form action returns to useActionState. Plain data only. */
export interface FormState<T = undefined> {
  status: "idle" | "success" | "error";
  /** English message for the whole form (error or confirmation). */
  message?: string;
  /** English message per input name. */
  fieldErrors?: Record<string, string>;
  data?: T;
}

export const idle: FormState<never> = { status: "idle" };

/** Turns a thrown error into a form state. Unknown errors never leak details. */
export function errorState(error: unknown): FormState<never> {
  if (error instanceof DomainValidationError) {
    const fieldErrors: Record<string, string> = {};
    for (const issue of error.issues) {
      const key = String(issue.path[0] ?? "form");
      fieldErrors[key] ??= issue.message;
    }
    return { status: "error", message: fieldErrors.form ?? "Check the highlighted field.", fieldErrors };
  }
  if (error instanceof DomainError) return { status: "error", message: error.message };
  console.error(error);
  return { status: "error", message: "Something went wrong. Please try again." };
}
