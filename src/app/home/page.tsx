import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Clocks, ClocksSkeleton } from "@/app/_components/clocks";
import { HeatmapEmptyState } from "@/app/_components/heatmap/empty-state";
import { PrivateNav } from "@/app/_components/private-nav";
import { PageShell } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { mondayOf } from "@/app/_components/heatmap/model";
import { expandForDisplay, loadAvailability, loadUpcomingCalls, toSchedule } from "@/app/_data/schedules";
import { runDomainFunction } from "@/domain/run";
import { findCommonFreeSlots } from "@/domain/time/overlap";
import { getDomainContext } from "@/lib/auth";
import { mascotsFor } from "@/lib/mascot";
import { DateTime } from "luxon";
import { InstallHint } from "@/app/_components/install-hint";
import { HomeBoard } from "./_components/home-board";

const QUARTER = 15 * 60_000;

export const metadata: Metadata = { title: "Home · CallMeNow" };

export default function HomePage() {
  return (
    <PageShell
      width="wide"
      homeHref="/home"
      nav={<PrivateNav current="home" />}
      hero={
        <Suspense fallback={<ClocksSkeleton />}>
          <HomeHero />
        </Suspense>
      }
    >
      <Suspense fallback={<PanelSkeleton />}>
        <Home />
      </Suspense>
    </PageShell>
  );
}

async function HomeHero() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  const { me, partner } = account;
  return (
    <>
      <h1 className="mb-4 text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] text-balance sm:text-[1.875rem]">
        You and {partner.displayName}
      </h1>
      <Clocks me={me} partner={partner} />
    </>
  );
}

async function Home() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  const { me, partner } = await loadAvailability();
  if (!partner) redirect("/welcome");

  if (!me.hasTypicalWeek || !partner.hasTypicalWeek) {
    const waitingFor = !me.hasTypicalWeek && !partner.hasTypicalWeek ? "both" : me.hasTypicalWeek ? "partner" : "me";
    return (
      <div className="pt-4">
        <HeatmapEmptyState partnerName={partner.displayName} waitingFor={waitingFor} />
      </div>
    );
  }

  const zone = me.timeZone;
  const now = DateTime.now().setZone(zone);
  const weekStart = mondayOf(now.toMillis(), zone);
  const ctx = await getDomainContext();
  const [viewerIntervals, partnerIntervals, upcoming, shared] = await Promise.all([
    expandForDisplay(me, weekStart, 14),
    expandForDisplay(partner, weekStart, 14),
    loadUpcomingCalls(15),
    runDomainFunction(
      findCommonFreeSlots,
      { viewer: toSchedule(me), partner: toSchedule(partner), fromDate: now.toISODate()!, days: 14, minDurationMinutes: 30 },
      ctx,
    ),
  ]);
  const mascots = mascotsFor(zone, partner.timeZone);

  return (
    <div className="space-y-4 pt-4">
      <InstallHint />
      <HomeBoard
        viewer={{ name: "You", timeZone: zone, mascot: mascots.viewer, intervals: viewerIntervals }}
        partner={{ name: partner.displayName, timeZone: partner.timeZone, mascot: mascots.partner, intervals: partnerIntervals }}
        calls={upcoming.occurrences.map((o) => ({ start: Date.parse(o.start), end: Date.parse(o.end) }))}
        weekStart={weekStart}
        slots={shared.slots
          // A stretch already under way starts at the next quarter hour.
          .map((s) => ({ start: Math.max(Date.parse(s.start), Math.ceil(now.toMillis() / QUARTER) * QUARTER), end: Date.parse(s.end) }))
          .filter((s) => s.end - s.start >= 30 * 60_000)
          .slice(0, 6)}
      />
    </div>
  );
}
