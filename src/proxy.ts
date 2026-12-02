import type { NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/proxy";

export async function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Run on every page request except:
     * - api/cron (machine-to-machine, authenticated by CRON_SECRET)
     * - api/calendar (calendar apps; the token in the URL is the credential)
     * - _next/static, _next/image, favicon and static image files
     */
    "/((?!api/cron|api/calendar|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
