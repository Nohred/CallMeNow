import "server-only";
import { createContext, type DomainContext } from "@/domain/context";
import { SupabaseAccountStore } from "@/lib/supabase/account-store";
import { SupabaseAvailabilityStore } from "@/lib/supabase/availability-store";
import { headers } from "next/headers";
import { getMailer } from "@/lib/mail";
import { SupabaseCalendarStore, SupabaseCallStore } from "@/lib/supabase/call-store";
import { SupabaseCallRequestStore } from "@/lib/supabase/request-store";
import { createClient } from "@/lib/supabase/server";

/*
 * Data access layer for auth. Every Server Component and Server Action that
 * touches user data gets its context from here, so it re-checks the session on
 * the server (the proxy's redirects are only an optimistic first filter).
 */

/** The verified user id from the session JWT, or null when signed out. */
export async function getUserId(): Promise<string | null> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) return null;
  return data.claims.sub;
}

/** Domain context bound to the signed-in user's own session (RLS applies). */
export async function getDomainContext(source: DomainContext["source"] = "ui"): Promise<DomainContext> {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const userId = !error && data?.claims.sub ? data.claims.sub : null;
  return createContext({
    userId,
    source,
    accounts: userId ? new SupabaseAccountStore(supabase, userId) : undefined,
    availability: userId ? new SupabaseAvailabilityStore(supabase, userId) : undefined,
    calls: userId ? new SupabaseCallStore(supabase, userId) : undefined,
    calendar: userId ? new SupabaseCalendarStore(supabase) : undefined,
    requests: userId ? new SupabaseCallRequestStore(supabase, userId) : undefined,
    mailer: userId ? getMailer() : undefined,
    appUrl: await appOrigin(),
  });
}

/**
 * This deployment's public origin, for links in emails. Production always
 * uses the real domain (never a client-supplied Host header); previews and
 * local runs use the host they are served on.
 */
async function appOrigin(): Promise<string> {
  if (process.env.VERCEL_ENV === "production") return "https://callmenow.nohred.com";
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  if (!host) return "https://callmenow.nohred.com";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}
