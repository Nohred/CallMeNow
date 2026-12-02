"use client";

import { cn } from "cn";
import { DateTime } from "luxon";
import { TogetherScene } from "@/components/illustrations";
import { inPlace } from "@/lib/place";
import { formatSlot, pickHighlight, type HeatmapDay } from "./model";

const TITLES = {
  now: "You’re both free right now",
  next: "Next time you’re both free",
  longest: "Your longest shared stretch this week",
} as const;

/**
 * The "You're both free" callout above the grid: the dinosaur and the
 * clownfish wave at each other at the water's edge. `days` are on the
 * viewer's clock. Text appears once the client knows the current time.
 */
export function BothFreeBanner({
  days,
  now,
  viewer,
  partner,
  onlyNow = false,
}: {
  /** Show the callout only while both are free right now (Home); otherwise also the next/longest stretch. */
  onlyNow?: boolean;
  days: HeatmapDay[];
  now: number | null;
  viewer: { name: string; timeZone: string };
  partner: { name: string; timeZone: string };
}) {
  const highlight = pickHighlight(days, now);
  if (!highlight || (onlyNow && highlight.kind !== "now")) return null;

  const viewerSlot = formatSlot(highlight, viewer.timeZone);
  const partnerSlot = formatSlot(highlight, partner.timeZone);
  const until = DateTime.fromMillis(highlight.end, { zone: viewer.timeZone }).toFormat("HH:mm");
  const untilThere = DateTime.fromMillis(highlight.end, { zone: partner.timeZone }).toFormat("HH:mm");

  return (
    <section
      aria-live="polite"
      data-testid="both-free"
      className="flex items-center gap-3 overflow-hidden rounded-surface bg-both-50 py-3 pr-4 pl-2 ring-1 ring-both-100 sm:gap-6 sm:pl-4"
    >
      <TogetherScene className="-my-2 -mr-5 origin-left scale-[0.78] sm:my-0 sm:mr-0 sm:scale-100" />
      <div className={cn("min-w-0 py-1 transition-opacity duration-300", now === null && "opacity-0")}>
        <h2 className="text-[1.0625rem] leading-snug font-bold text-both-700">{TITLES[highlight.kind]}</h2>
        {highlight.kind === "now" ? (
          <p className="mt-0.5 text-[0.9375rem] text-ink">
            Until <strong className="font-semibold tabular-nums">{until}</strong> your time, which is{" "}
            <strong className="font-semibold tabular-nums">{untilThere}</strong> {inPlace(partner.timeZone)}.
          </p>
        ) : (
          <p className="mt-0.5 text-[0.9375rem] text-ink">
            <strong className="font-semibold tabular-nums">{viewerSlot}</strong> your time, which is{" "}
            <strong className="font-semibold tabular-nums">{partnerSlot}</strong> {inPlace(partner.timeZone)} for{" "}
            {partner.name}.
          </p>
        )}
      </div>
    </section>
  );
}
