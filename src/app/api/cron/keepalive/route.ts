import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { getPublicEnv, getServerEnv } from "@/lib/env";

/*
 * Daily ping (vercel.json → crons) so the Supabase free project is never paused
 * for inactivity. Vercel sends `Authorization: Bearer <CRON_SECRET>`.
 * Uses only the publishable key and calls public.keepalive(), which reads no data.
 */

const AuthHeaderSchema = z
  .string()
  .max(512)
  .regex(/^Bearer [\x21-\x7e]+$/)
  .describe("Authorization header sent by Vercel Cron.");

/** Constant-time comparison of two secrets of any length. */
function safeEqual(a: string, b: string): boolean {
  const digest = (s: string) => createHash("sha256").update(s).digest();
  return timingSafeEqual(digest(a), digest(b));
}

function json(body: Record<string, unknown>, status: number) {
  return Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

export async function GET(request: Request) {
  const header = AuthHeaderSchema.safeParse(request.headers.get("authorization"));
  const { CRON_SECRET } = getServerEnv();
  if (!header.success || !safeEqual(header.data, `Bearer ${CRON_SECRET}`)) {
    return json({ ok: false, error: "Unauthorized" }, 401);
  }

  const env = getPublicEnv();
  const supabase = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("keepalive");
  if (error) {
    console.error("Supabase keepalive failed:", error.message);
    return json({ ok: false, error: "Supabase did not respond." }, 502);
  }

  const at = z.string().safeParse(data);
  return json({ ok: true, at: at.success ? at.data : null }, 200);
}
