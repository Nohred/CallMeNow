import { z } from "zod";
import type { DomainContext } from "./context";

/*
 * Every domain function is declared through these helpers so it always has:
 * a name, an LLM-friendly description, Zod input/output schemas, a `summary`
 * in its output, and — for writes — a `dryRun` input and an `applied` output.
 */

export const summaryField = z
  .string()
  .describe("One-sentence, human-readable English summary of the result.");

export const dryRunField = z
  .boolean()
  .default(false)
  .describe("If true, compute and return the proposed change without saving anything (preview).");

export const appliedField = z
  .boolean()
  .describe("True if the change was saved; false when dryRun was requested.");

type Shape = z.ZodRawShape;

export type ReadOutput<O extends Shape> = z.ZodObject<O & { summary: typeof summaryField }>;
export type WriteInput<I extends Shape> = z.ZodObject<I & { dryRun: typeof dryRunField }>;
export type WriteOutput<O extends Shape> = z.ZodObject<
  O & { applied: typeof appliedField; summary: typeof summaryField }
>;

export interface DomainFunction<
  In extends z.ZodObject = z.ZodObject,
  Out extends z.ZodObject = z.ZodObject,
> {
  /** camelCase name, used as the LLM tool name. */
  name: string;
  /** What the function does, written for a language model choosing a tool. */
  description: string;
  kind: "read" | "write";
  input: In;
  output: Out;
  handler: (input: z.output<In>, ctx: DomainContext) => Promise<z.input<Out>>;
}

interface Definition<I extends Shape, O extends Shape, In extends z.ZodObject, Out extends z.ZodObject> {
  name: string;
  description: string;
  input: z.ZodObject<I>;
  output: z.ZodObject<O>;
  handler: (input: z.output<In>, ctx: DomainContext) => Promise<z.input<Out>>;
}

const NAME = /^[a-z][A-Za-z0-9]{2,63}$/;

function assertName(name: string) {
  if (!NAME.test(name)) throw new Error(`Invalid domain function name: ${name}`);
}

export function defineReadFunction<I extends Shape, O extends Shape>(
  def: Definition<I, O, z.ZodObject<I>, ReadOutput<O>>,
): DomainFunction<z.ZodObject<I>, ReadOutput<O>> {
  assertName(def.name);
  return {
    name: def.name,
    description: def.description,
    kind: "read",
    input: def.input,
    output: def.output.extend({ summary: summaryField }) as ReadOutput<O>,
    handler: def.handler,
  };
}

export function defineWriteFunction<I extends Shape, O extends Shape>(
  def: Definition<I, O, WriteInput<I>, WriteOutput<O>>,
): DomainFunction<WriteInput<I>, WriteOutput<O>> {
  assertName(def.name);
  return {
    name: def.name,
    description: def.description,
    kind: "write",
    input: def.input.extend({ dryRun: dryRunField }) as WriteInput<I>,
    output: def.output.extend({ applied: appliedField, summary: summaryField }) as WriteOutput<O>,
    handler: def.handler,
  };
}
