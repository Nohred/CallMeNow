import { NextResponse, type NextRequest } from "next/server";
import { buildCalendar } from "@/domain/calls/ics";
import { getDomainContext } from "@/lib/auth";

/**
 * "Add to calendar": one call as an .ics file, for the signed-in member of its
 * couple (RLS decides what getCall can see).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await getDomainContext();
  if (!ctx.userId || !ctx.calls || !ctx.accounts) return new NextResponse("Not signed in.", { status: 401 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse("Not found.", { status: 404 });

  const [call, account] = await Promise.all([ctx.calls.getCall(id), ctx.accounts.getAccount()]);
  if (!call || call.status !== "scheduled" || !account?.partner) return new NextResponse("Not found.", { status: 404 });

  const body = buildCalendar([
    {
      call,
      options: {
        summary: `Call with ${account.partner.displayName}`,
        description: "Booked in CallMeNow.",
        url: new URL("/calls", request.nextUrl.origin).toString(),
      },
    },
  ]);
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": `attachment; filename="callmenow-call.ics"`,
      "Cache-Control": "private, no-store",
    },
  });
}
