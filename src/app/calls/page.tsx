import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { loadCallRequests, loadUpcomingCalls } from "@/app/_data/schedules";
import { RequestsPanel } from "@/app/_components/requests-panel";
import { mascotsFor } from "@/lib/mascot";
import { PrivateNav } from "@/app/_components/private-nav";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { CallsList, type CallSeries } from "./_components/calls-list";

export const metadata: Metadata = { title: "Calls · CallMeNow" };

export default function CallsPage() {
  return (
    <PageShell homeHref="/home" nav={<PrivateNav current="calls" />}>
      <PageTitle title="Calls" lead="Your upcoming calls, on both clocks. Add them to your phone’s calendar to get a reminder 15 minutes before." />
      <Suspense fallback={<PanelSkeleton count={2} />}>
        <Calls />
      </Suspense>
    </PageShell>
  );
}

async function Calls() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  const [{ occurrences }, { requests }] = await Promise.all([loadUpcomingCalls(60), loadCallRequests()]);
  const mascots = mascotsFor(account.me.timeZone, account.partner.timeZone);

  // One row per call (a weekly series shows its next occurrence).
  const series = new Map<string, CallSeries>();
  for (const o of occurrences) {
    const existing = series.get(o.callId);
    if (existing) existing.count++;
    else series.set(o.callId, { ...o, count: 1 });
  }

  return (
    <div className="space-y-4">
      <RequestsPanel
        requests={requests}
        me={{ name: account.me.displayName, timeZone: account.me.timeZone, mascot: mascots.viewer }}
        partner={{ name: account.partner.displayName, timeZone: account.partner.timeZone, mascot: mascots.partner }}
      />
      <CallsList
        calls={[...series.values()]}
        me={{ timeZone: account.me.timeZone }}
        partner={{ name: account.partner.displayName, timeZone: account.partner.timeZone }}
      />
      <p className="px-1 text-sm text-ink-muted">
        Want every call in your calendar automatically?{" "}
        <Link href="/settings#calendar" className="font-semibold text-primary underline underline-offset-2">
          Subscribe in Settings
        </Link>
        .
      </p>
    </div>
  );
}
