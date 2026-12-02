import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { sampleMexico, sampleNetherlands } from "@/app/_components/heatmap/fixtures";
import { Heatmap, type HeatmapPerson } from "@/app/_components/heatmap/heatmap";
import { HeatmapEmptyState } from "@/app/_components/heatmap/empty-state";
import { addDays, type TimeSpan } from "@/app/_components/heatmap/model";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { createContext, expandWeeklyAvailability, runDomainFunction, type PersonSchedule } from "@/domain";
import { localToInstant } from "@/domain/time/expand";
import { mascotsFor } from "@/lib/mascot";

/*
 * Design preview: the real heatmap fed with sample weeks, so the design can be
 * reviewed (and tested end to end) before phase 3 brings real schedules. Only
 * served when CALLMENOW_DESIGN_PREVIEW=1 (local dev and Playwright), never on
 * Vercel.
 */

export const metadata: Metadata = { title: "Design preview · CallMeNow", robots: { index: false } };

export default function DesignPreviewPage() {
  // Checked before anything streams, so production answers with a real 404 status.
  if (process.env.CALLMENOW_DESIGN_PREVIEW !== "1") notFound();
  return (
    <PageShell width="wide">
      <Suspense fallback={<PanelSkeleton />}>
        <Preview />
      </Suspense>
    </PageShell>
  );
}

async function intervals(schedule: PersonSchedule, weekStart: string): Promise<HeatmapPerson["intervals"]> {
  const { intervals } = await runDomainFunction(
    expandWeeklyAvailability,
    { schedule, fromDate: addDays(weekStart, -1), days: 9 },
    createContext(),
  );
  return intervals.map((i) => ({ start: Date.parse(i.start), end: Date.parse(i.end), status: i.status }));
}

async function people(weekStart: string, viewerIsMexico: boolean): Promise<[HeatmapPerson, HeatmapPerson]> {
  const [mx, nl] = await Promise.all([intervals(sampleMexico, weekStart), intervals(sampleNetherlands, weekStart)]);
  const ana = { name: "Ana", timeZone: sampleMexico.timeZone, intervals: mx };
  const ben = { name: "Ben", timeZone: sampleNetherlands.timeZone, intervals: nl };
  const [viewer, partner] = viewerIsMexico ? [ana, ben] : [ben, ana];
  const m = mascotsFor(viewer.timeZone, partner.timeZone);
  return [
    { ...viewer, name: "You", mascot: m.viewer },
    { ...partner, mascot: m.partner },
  ];
}

const call = (date: string, start: string, end: string, zone: string): TimeSpan => {
  const min = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return { start: localToInstant(date, min(start), zone), end: localToInstant(date, min(end), zone) };
};

async function Preview() {
  await connection();

  const MX = sampleMexico.timeZone;
  const winter = "2027-01-11";
  const spring = "2027-03-22";
  const autumn = "2027-10-25";
  const [winterPeople, springPeople, autumnPeople] = await Promise.all([
    people(winter, true),
    people(spring, false),
    people(autumn, false),
  ]);
  const calls = [call("2027-01-12", "07:00", "08:00", MX), call("2027-01-16", "10:00", "11:30", MX)];

  return (
    <>
      <PageTitle
        title="Design preview"
        lead="The weekly heatmap with sample weeks for Ana (Mexico) and Ben (the Netherlands). Real schedules arrive with the next update."
      />
      <div className="space-y-12">
        <div data-testid="preview-winter">
          <Heatmap viewer={winterPeople[0]} partner={winterPeople[1]} calls={calls} weekStart={winter} title="A winter week" />
        </div>
        <div data-testid="preview-spring">
          <Heatmap viewer={springPeople[0]} partner={springPeople[1]} weekStart={spring} title="Clocks go forward in the Netherlands" />
        </div>
        <div data-testid="preview-autumn">
          <Heatmap viewer={autumnPeople[0]} partner={autumnPeople[1]} weekStart={autumn} title="Clocks go back in the Netherlands" />
        </div>
        <div data-testid="preview-empty">
          <HeatmapEmptyState partnerName="Ben" />
        </div>
      </div>
    </>
  );
}
