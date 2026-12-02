import { connection } from "next/server";
import { listCallRequests } from "@/domain/requests/functions";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";

/** Number of call requests waiting for my answer, as a small badge on the Home pill. */
export async function RequestsBadge() {
  await connection();
  const ctx = await getDomainContext();
  if (!ctx.userId) return null;
  let waiting = 0;
  try {
    const { requests } = await runDomainFunction(listCallRequests, {}, ctx);
    waiting = requests.filter((r) => r.direction === "incoming" && r.status === "pending").length;
  } catch {
    return null; // Not paired yet, or a hiccup: the badge is optional.
  }
  if (waiting === 0) return null;
  return (
    <span className="ml-1.5 inline-grid min-w-5 place-items-center rounded-full bg-coral px-1 text-[0.6875rem] leading-5 font-bold text-ink">
      {waiting}
      <span className="sr-only"> {waiting === 1 ? "call request" : "call requests"} waiting</span>
    </span>
  );
}
