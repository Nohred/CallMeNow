import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Clocks, ClocksSkeleton } from "@/app/_components/clocks";
import { HeatmapEmptyState } from "@/app/_components/heatmap/empty-state";
import { PrivateNav } from "@/app/_components/private-nav";
import { PageShell } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { todayOn } from "@/app/_components/heatmap/model";
import { expandForDisplay, loadAvailability, loadCallRequests, loadUpcomingCalls, toSchedule, type PersonAvailability } from "@/app/_data/schedules";
import { RequestsPanel } from "@/app/_components/requests-panel";
import { describeDay } from "@/domain/availability/grid";
import { nextClockChange } from "@/domain/time/clock-changes";
import { localTimeToMinutes } from "@/domain/time/local";
import { runDomainFunction } from "@/domain/run";
import { findCommonFreeSlots } from "@/domain/time/overlap";
import { getDomainContext } from "@/lib/auth";
import { mascotsFor } from "@/lib/mascot";
import { DateTime } from "luxon";
import { InstallHint } from "@/app/_components/install-hint";
import { ComingUp, type ComingUpItem } from "./_components/coming-up";
import { HomeBoard } from "./_components/home-board";
import { StatsStrip } from "./_components/stats-strip";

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
  const since = account.coupleSince ? DateTime.fromISO(account.coupleSince).setZone(me.timeZone).toFormat("LLLL yyyy") : null;
  return (
    <>
      <h1 className="text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] text-balance sm:text-[1.875rem]">
        {account.coupleName ?? `${me.displayName} & ${partner.displayName}`}
      </h1>
      <p className="mb-4 text-[0.9375rem] text-wave-text">
        {account.coupleName ? `${me.displayName} & ${partner.displayName}` : "Just the two of you"}
        {since ? ` · together on CallMeNow since ${since}` : ""}
      </p>
      <Clocks me={me} partner={partner} greet />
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
  // Rolling windows: the 7 days start on each person's own today.
  const startDates = { viewer: todayOn(zone, now.toMillis()), partner: todayOn(partner.timeZone, now.toMillis()) };
  const from = startDates.viewer < startDates.partner ? startDates.viewer : startDates.partner;
  const ctx = await getDomainContext();
  const [viewerIntervals, partnerIntervals, upcoming, shared, requests] = await Promise.all([
    expandForDisplay(me, from, 15),
    expandForDisplay(partner, from, 15),
    loadUpcomingCalls(15),
    runDomainFunction(
      findCommonFreeSlots,
      { viewer: toSchedule(me), partner: toSchedule(partner), fromDate: now.toISODate()!, days: 14, minDurationMinutes: 30 },
      ctx,
    ),
    loadCallRequests(),
  ]);
  const mascots = mascotsFor(zone, partner.timeZone);
  const nowMs = now.toMillis();
  const weekEnd = nowMs + 7 * 86_400_000;
  const sharedMinutes = shared.slots.reduce((sum, s) => {
    const a = Math.max(Date.parse(s.start), nowMs);
    const b = Math.min(Date.parse(s.end), weekEnd);
    return b - a >= 30 * 60_000 ? sum + Math.round((b - a) / 60_000) : sum;
  }, 0);
  const calls = upcoming.occurrences.map((o) => ({ start: Date.parse(o.start), end: Date.parse(o.end) }));
  const nextCall = calls.find((c) => c.end > nowMs) ?? null;
  const change = nextClockChange(zone, partner.timeZone, nowMs);
  const comingUp = [...exceptionDays("me", me, now.toISODate()!), ...exceptionDays("partner", partner, now.toISODate()!)]
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 5);
  const people = {
    me: { name: account.me.displayName, timeZone: zone, mascot: mascots.viewer },
    partner: { name: partner.displayName, timeZone: partner.timeZone, mascot: mascots.partner },
  };

  return (
    <div className="space-y-4 pt-4">
      <InstallHint />
      <RequestsPanel requests={requests.requests} me={people.me} partner={people.partner} />
      <StatsStrip
        nextCall={nextCall}
        sharedMinutes={sharedMinutes}
        callsThisWeek={calls.filter((c) => c.start < weekEnd && c.end > nowMs).length}
        clockChange={change}
        myZone={zone}
        partnerName={partner.displayName}
      />
      <HomeBoard
        viewer={{ name: "You", timeZone: zone, mascot: mascots.viewer, intervals: viewerIntervals }}
        partner={{ name: partner.displayName, timeZone: partner.timeZone, mascot: mascots.partner, intervals: partnerIntervals }}
        calls={calls}
        startDates={startDates}
        slots={shared.slots
          // A stretch already under way starts at the next quarter hour.
          .map((s) => ({ start: Math.max(Date.parse(s.start), Math.ceil(now.toMillis() / QUARTER) * QUARTER), end: Date.parse(s.end) }))
          .filter((s) => s.end - s.start >= 30 * 60_000)
          .slice(0, 6)}
      />
      <ComingUp items={comingUp} me={people.me} partner={people.partner} />
    </div>
  );
}

/** One "Coming up" row per upcoming exception date of `person`. */
function exceptionDays(who: "me" | "partner", person: PersonAvailability, today: string): ComingUpItem[] {
  const byDate = new Map<string, PersonAvailability["exceptions"]>();
  for (const e of person.exceptions) if (e.date >= today) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  return [...byDate.entries()].map(([date, list]) => ({
    who,
    date,
    note: list.find((e) => e.note)?.note ?? null,
    description: describeDay(list.map((e) => ({ startMin: localTimeToMinutes(e.start), endMin: localTimeToMinutes(e.end), status: e.status }))),
  }));
}
