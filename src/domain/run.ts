import { z } from "zod";
import type { DomainContext } from "./context";
import type { DomainFunction } from "./define";

/** Thrown when a caller (UI, Server Action, assistant) sends invalid input. */
export class DomainValidationError extends Error {
  constructor(
    readonly functionName: string,
    readonly issues: z.core.$ZodIssue[],
    pretty: string,
  ) {
    super(`Invalid input for ${functionName}:\n${pretty}`);
    this.name = "DomainValidationError";
  }
}

/**
 * The only way callers should invoke a domain function: validates the raw input
 * at the boundary, runs the handler, then validates the output it promises.
 */
export async function runDomainFunction<In extends z.ZodObject, Out extends z.ZodObject>(
  fn: DomainFunction<In, Out>,
  rawInput: unknown,
  ctx: DomainContext,
): Promise<z.output<Out>> {
  const parsed = fn.input.safeParse(rawInput);
  if (!parsed.success) {
    throw new DomainValidationError(fn.name, parsed.error.issues, z.prettifyError(parsed.error));
  }
  const result = await fn.handler(parsed.data, ctx);
  return fn.output.parse(result);
}
