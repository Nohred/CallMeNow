import { z } from "zod";

/**
 * Public env vars are inlined into the client bundle by Next.js, so they must be
 * referenced as literal `process.env.NEXT_PUBLIC_*` expressions (no dynamic access).
 */
const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .url({ protocol: /^https?$/ })
    .describe("Base URL of the Supabase project (or the local stack)."),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z
    .string()
    .min(20)
    .describe("Supabase publishable (anon) key. Safe for the browser; RLS protects data."),
});

const serverEnvSchema = z.object({
  CRON_SECRET: z
    .string()
    .min(32, "CRON_SECRET must be at least 32 characters.")
    .describe("Shared secret Vercel Cron sends as a Bearer token."),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

function formatIssues(error: z.ZodError): string {
  return error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
}

export function getPublicEnv(): PublicEnv {
  const parsed = publicEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  if (!parsed.success) {
    throw new Error(
      `Missing or invalid public environment variables (see .env.example): ${formatIssues(parsed.error)}`,
    );
  }
  return parsed.data;
}

/** Server-only variables. Never import this from a Client Component. */
export function getServerEnv(): ServerEnv {
  if (typeof window !== "undefined") {
    throw new Error("getServerEnv() must not be called in the browser.");
  }
  const parsed = serverEnvSchema.safeParse({ CRON_SECRET: process.env.CRON_SECRET });
  if (!parsed.success) {
    throw new Error(
      `Missing or invalid server environment variables (see .env.example): ${formatIssues(parsed.error)}`,
    );
  }
  return parsed.data;
}
