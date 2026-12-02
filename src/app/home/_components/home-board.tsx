"use client";

import { DateTime } from "luxon";
import { useEffect, useState } from "react";
import { BookingSheet } from "@/app/_components/booking-sheet";
import { FormMessage } from "@/app/_components/form";
import { Heatmap, type HeatmapClock, type HeatmapPerson } from "@/app/_components/heatmap/heatmap";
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

const CLOCK_KEY = "callmenow:clock";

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
  startDates,
  slots,
}: {
  viewer: HeatmapPerson;
  partner: HeatmapPerson;
  calls: TimeSpan[];
  /** Today on each person's clock: the heatmap's 7 days start there. */
  startDates: { viewer: string; partner: string };
  slots: SharedSlot[];
}) {
  // Whose clock everything is shown on; remembered on this device.
  const [clock, setClock] = useState<HeatmapClock>("viewer");
  useEffect(() => {
    // Read after mount: localStorage only exists in the browser.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (localStorage.getItem(CLOCK_KEY) === "partner") setClock("partner");
  }, []);
  const chooseClock = (next: HeatmapClock) => {
    setClock(next);
    localStorage.setItem(CLOCK_KEY, next);
  };
  const [first, second] = clock === "viewer" ? [viewer, partner] : [partner, viewer];
  const [booking, setBooking] = useState<{ start: number; ask: boolean } | null>(null);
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
        weekStart={startDates}
        weeks={2}
        clock={clock}
        onClockChange={chooseClock}
        title="Your next two weeks"
        bannerOnlyNow
        onBook={(start, ask = false) => {
          setDone(null);
          setBooking({ start, ask });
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
              <li key={slot.start} className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex items-center gap-2 font-semibold tabular-nums">
                    <MascotBadge kind={first.mascot} size={22} />
                    {span(slot, first.timeZone)}
                    {first !== viewer && <span className="font-normal text-ink-muted">{inPlace(first.timeZone)}</span>}
                    <span className="text-sm font-normal text-ink-muted">· {length(slot)}</span>
                  </p>
                  <p className="flex items-center gap-2 text-sm text-ink-muted tabular-nums">
                    <MascotBadge kind={second.mascot} size={22} />
                    {span(slot, second.timeZone)} {second === viewer ? "your time" : inPlace(second.timeZone)}
                  </p>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
                  <button
                    type="button"
                    className={buttonClass("secondary", "h-11 px-4 text-sm")}
                    onClick={() => {
                      setDone(null);
                      setBooking({ start: slot.start, ask: false });
                    }}
                  >
                    Book
                  </button>
                  <button
                    type="button"
                    className={buttonClass("secondary", "h-11 px-3 text-sm")}
                    onClick={() => {
                      setDone(null);
                      setBooking({ start: slot.start, ask: true });
                    }}
                  >
                    Ask {partner.name}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BookingSheet
        open={booking !== null}
        start={booking?.start ?? null}
        mode={{ kind: "book", ask: booking?.ask ?? false }}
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
