import { createClient } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { buildCalendar } from "@/domain/calls/ics";
import { getPublicEnv } from "@/lib/env";
import type { Database } from "@/lib/supabase/database.types";

/**
 * Calendar subscription feed: /api/calendar/<token>.ics. No session: the long
 * random token is the credential. The anonymous calendar_feed() RPC only
 * returns the calls of the token owner's couple (never the service role key).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const token = file.replace(/\.ics$/, "");
  const notFound = new NextResponse("Not found.", { status: 404, headers: { "Cache-Control": "no-store" } });
  if (!/^[0-9a-f]{64}$/.test(token)) return notFound;

  const env = getPublicEnv();
  const supabase = createClient<Database>(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data, error } = await supabase.rpc("calendar_feed", { feed_token: token });
  if (error) {
    console.error("calendar feed:", error.code);
    return new NextResponse("Try again later.", { status: 503 });
  }
  // An unknown or revoked token gets an empty calendar, the same as a couple
  // without calls, so the response never reveals whether a token was ever valid.

  const url = new URL("/calls", request.nextUrl.origin).toString();
  const body = buildCalendar(
    data.map((row) => ({
      call: {
        id: row.id,
        startsAt: new Date(row.starts_at).toISOString(),
        durationMin: row.duration_min,
        recurrence: row.recurrence,
        status: row.status,
        timeZone: row.time_zone,
        createdAt: new Date(row.created_at).toISOString(),
        updatedAt: new Date(row.updated_at).toISOString(),
      },
      options: {
        summary: row.partner_name ? `Call with ${row.partner_name}` : "CallMeNow call",
        description: "Booked in CallMeNow.",
        url,
      },
    })),
    { name: "CallMeNow" },
  );
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `inline; filename="callmenow.ics"`,
      "Cache-Control": "private, max-age=300",
      "X-Robots-Tag": "noindex",
    },
  });
}
