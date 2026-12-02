import type { Metadata } from "next";
import { DateTime } from "luxon";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { expandForDisplay, loadAvailability } from "@/app/_data/schedules";
import { buildPersonWeek, mondayOf } from "@/app/_components/heatmap/model";
import { PrivateNav } from "@/app/_components/private-nav";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { blocksToHours, describeDay, emptyWeek, rulesToStored, storedToGrid } from "@/domain/availability/grid";
import { localTimeToMinutes } from "@/domain/time/local";
import { inPlace } from "@/lib/place";
import { Exceptions, type ExceptionDay } from "./_components/exceptions";
import { PartnerWeek } from "./_components/partner-week";
import { WeekEditor } from "./_components/week-editor";

export const metadata: Metadata = { title: "My week · CallMeNow" };

export default function WeekPage() {
  return (
    <PageShell width="wide" homeHref="/home" nav={<PrivateNav current="week" />}>
      <PageTitle
        title="My week"
        lead="Paint when you’re busy or asleep. Everything else counts as free, and your partner sees it on their own clock."
      />
      <Suspense fallback={<PanelSkeleton count={2} />}>
        <Week />
      </Suspense>
    </PageShell>
  );
}

async function Week() {
  const [account, availability] = await Promise.all([loadAccount(), loadAvailability()]);
  const { me, partner } = availability;
  const zone = me.timeZone;
  const place = inPlace(zone);
  const now = DateTime.now().setZone(zone);
  const today = now.toISODate()!;

  const template = me.hasTypicalWeek ? storedToGrid(rulesToStored(me.weeklyRules, false)) : emptyWeek();

  const byDate = new Map<string, typeof me.exceptions>();
  for (const e of me.exceptions) if (e.date >= today) byDate.set(e.date, [...(byDate.get(e.date) ?? []), e]);
  const exceptions: ExceptionDay[] = [...byDate.entries()].map(([date, list]) => {
    const blocks = list.map((e) => ({ startMin: localTimeToMinutes(e.start), endMin: localTimeToMinutes(e.end), status: e.status }));
    return { date, hours: blocksToHours(blocks), note: list.find((e) => e.note)?.note ?? null, description: describeDay(blocks) };
  });

  const weekStart = mondayOf(now.toMillis(), zone);
  const partnerDays =
    account.pairing === "paired" && partner?.hasTypicalWeek
      ? buildPersonWeek(weekStart, zone, await expandForDisplay(partner, weekStart, 14), 14)
      : null;

  return (
    <div className="space-y-6">
      <WeekEditor initial={template} hasTypicalWeek={me.hasTypicalWeek} place={place} />
      <Exceptions
        template={template}
        exceptions={exceptions}
        today={today}
        maxDate={now.plus({ years: 1 }).toISODate()!}
        place={place}
      />
      {partner && partnerDays && <PartnerWeek name={partner.displayName} place={place} days={partnerDays} today={today} />}
      {partner && !partnerDays && (
        <p className="rounded-control bg-surface px-4 py-3 text-[0.9375rem] text-ink-muted shadow-rest">
          {partner.displayName} hasn’t painted their week yet. It will show up here on your clock once they do.
        </p>
      )}
    </div>
  );
}
