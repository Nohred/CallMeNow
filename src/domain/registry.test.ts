import { describe, expect, it } from "vitest";
import { z } from "zod";
import { createContext } from "./context";
import { defineWriteFunction } from "./define";
import { domainRegistry, getDomainFunction, toToolDefinitions } from "./registry";
import { runDomainFunction } from "./run";

type JsonSchema = {
  description?: string;
  properties?: Record<string, JsonSchema>;
  items?: JsonSchema;
  anyOf?: JsonSchema[];
  oneOf?: JsonSchema[];
  allOf?: JsonSchema[];
};

/** Collects the path of every object property that lacks a description. */
function undocumented(schema: JsonSchema, path = "$"): string[] {
  const missing: string[] = [];
  for (const [key, prop] of Object.entries(schema.properties ?? {})) {
    if (!prop.description) missing.push(`${path}.${key}`);
    missing.push(...undocumented(prop, `${path}.${key}`));
  }
  if (schema.items) missing.push(...undocumented(schema.items, `${path}[]`));
  for (const variant of [...(schema.anyOf ?? []), ...(schema.oneOf ?? []), ...(schema.allOf ?? [])]) {
    missing.push(...undocumented(variant, path));
  }
  return missing;
}

describe("domain registry", () => {
  it("has unique camelCase names and a description for each function", () => {
    const names = domainRegistry.map((fn) => fn.name);
    expect(new Set(names).size).toBe(names.length);
    for (const fn of domainRegistry) {
      expect(fn.name).toMatch(/^[a-z][A-Za-z0-9]+$/);
      expect(fn.description.length).toBeGreaterThan(40);
    }
  });

  it("converts every input to JSON Schema with a description on every field", () => {
    for (const tool of toToolDefinitions()) {
      expect(tool.inputSchema).toMatchObject({ type: "object" });
      expect(undocumented(tool.inputSchema as JsonSchema), tool.name).toEqual([]);
    }
  });

  it("documents every output field too, and always includes a summary", () => {
    for (const fn of domainRegistry) {
      const schema = z.toJSONSchema(fn.output, { io: "output" }) as JsonSchema;
      expect(undocumented(schema), fn.name).toEqual([]);
      expect(schema.properties).toHaveProperty("summary");
    }
  });

  it("looks functions up by name", () => {
    expect(getDomainFunction("findCommonFreeSlots")?.kind).toBe("read");
    expect(getDomainFunction("doesNotExist")).toBeUndefined();
  });
});

describe("defineWriteFunction", () => {
  const saved: string[] = [];
  const renameThing = defineWriteFunction({
    name: "renameThing",
    description: "Test-only write function that renames a thing, used to check the write contract.",
    input: z.object({ name: z.string().min(1).describe("New name for the thing.") }),
    output: z.object({ name: z.string().describe("The name that was (or would be) saved.") }),
    async handler({ name, dryRun }) {
      if (!dryRun) saved.push(name);
      return { name, applied: !dryRun, summary: `${dryRun ? "Would rename" : "Renamed"} to ${name}.` };
    },
  });

  it("adds a dryRun input that defaults to false and an applied output", async () => {
    expect(renameThing.kind).toBe("write");
    const input = z.toJSONSchema(renameThing.input, { io: "input" }) as JsonSchema;
    expect(input.properties).toHaveProperty("dryRun");
    expect(undocumented(input)).toEqual([]);
    const output = z.toJSONSchema(renameThing.output, { io: "output" }) as JsonSchema;
    expect(Object.keys(output.properties ?? {})).toEqual(expect.arrayContaining(["applied", "summary"]));
  });

  it("previews with dryRun and saves without it", async () => {
    const ctx = createContext({ userId: "u1" });
    const preview = await runDomainFunction(renameThing, { name: "Ana", dryRun: true }, ctx);
    expect(preview).toEqual({ name: "Ana", applied: false, summary: "Would rename to Ana." });
    expect(saved).toEqual([]);

    const applied = await runDomainFunction(renameThing, { name: "Ana" }, ctx);
    expect(applied.applied).toBe(true);
    expect(saved).toEqual(["Ana"]);
  });
});
