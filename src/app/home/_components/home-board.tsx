"use client";

import { DateTime } from "luxon";
import { useState } from "react";
import { BookingSheet } from "@/app/_components/booking-sheet";
import { FormMessage } from "@/app/_components/form";
import { Heatmap, type HeatmapPerson } from "@/app/_components/heatmap/heatmap";
import type { TimeSpan } from "@/app/_components/heatmap/model";
import { buttonClass, surfaceClass } from "@/app/_components/styles";
import { MascotBadge } from "@/components/illustrations";
import { inPlace } from "@/lib/place";

export interface SharedSlot {
  start: number;
  end: number;
}

function span(slot: SharedSlot, zone: string) {
  const a = DateTime.fromMillis(slot.start, { zone });
  const b = DateTime.fromMillis(slot.end, { zone });
  const end = b.hour === 0 && b.minute === 0 ? "24:00" : b.toFormat("HH:mm");
  const sameDay = a.toISODate() === b.minus({ minutes: 1 }).toISODate();
  return `${a.toFormat("ccc d LLL, HH:mm")}–${sameDay ? end : `${b.toFormat("ccc")} ${end}`}`;
}

function length(slot: SharedSlot) {
  const minutes = Math.round((slot.end - slot.start) / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`;
}

/**
 * Home's interactive part: the two-week heatmap with real data, the "Next
 * shared time" list, and the booking sheet both of them open.
 */
export function HomeBoard({
  viewer,
  partner,
  calls,
  weekStart,
  slots,
}: {
  viewer: HeatmapPerson;
  partner: HeatmapPerson;
  calls: TimeSpan[];
  weekStart: string;
  slots: SharedSlot[];
}) {
  const [booking, setBooking] = useState<number | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const upcoming = slots;

  return (
    <div className="space-y-6">
      {done && (
        <div className={`${surfaceClass} px-5 py-4 shadow-rest`}>
          <FormMessage status="success" message={done} />
        </div>
      )}
      <Heatmap
        viewer={viewer}
        partner={partner}
        calls={calls}
        weekStart={weekStart}
        weeks={2}
        title="Your next two weeks"
        bannerOnlyNow
        onBook={(start) => {
          setDone(null);
          setBooking(start);
        }}
      />

      <section aria-labelledby="next-shared" className={`${surfaceClass} -mx-2 px-4 py-5 shadow-rest sm:mx-0 sm:p-7`}>
        <h2 id="next-shared" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
          Next shared time
        </h2>
        <p className="mt-0.5 text-sm text-ink-muted">Stretches of 30 minutes or more when you’re both free, on both clocks.</p>
        {upcoming.length === 0 ? (
          <p className="mt-4 text-[0.9375rem] text-ink-muted">No shared free time in the next two weeks. You can still book a call at any time.</p>
        ) : (
          <ul className="mt-4 divide-y divide-rule" aria-label="Shared free time">
            {upcoming.map((slot) => (
              <li key={slot.start} className="flex flex-wrap items-center gap-3 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-center gap-2 font-semibold tabular-nums">
                    <MascotBadge kind={viewer.mascot} size={22} />
                    {span(slot, viewer.timeZone)}
                    <span className="text-sm font-normal text-ink-muted">· {length(slot)}</span>
                  </p>
                  <p className="flex items-center gap-2 text-sm text-ink-muted tabular-nums">
                    <MascotBadge kind={partner.mascot} size={22} />
                    {span(slot, partner.timeZone)} {inPlace(partner.timeZone)}
                  </p>
                </div>
                <button
                  type="button"
                  className={buttonClass("secondary", "h-11 px-4 text-sm")}
                  onClick={() => {
                    setDone(null);
                    setBooking(slot.start);
                  }}
                >
                  Book
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BookingSheet
        open={booking !== null}
        start={booking}
        mode={{ kind: "book" }}
        me={{ timeZone: viewer.timeZone }}
        partner={{ name: partner.name, timeZone: partner.timeZone }}
        onClose={() => setBooking(null)}
        onDone={(summary) => {
          setBooking(null);
          setDone(summary);
        }}
      />
    </div>
  );
}
