"use client";

import { useEffect, useState } from "react";
import { MascotBadge } from "@/components/illustrations";
import { describeTimeDifference, minutesAhead, readClock } from "@/domain/time/clock";
import { mascotsFor } from "@/lib/mascot";
import { placeFor } from "@/lib/place";

interface Person {
  displayName: string;
  timeZone: string;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Both people's current local time, ticking, for the wave header. Each person
 * has their mascot and country. Rendered after mount to avoid a server/client
 * time mismatch.
 */
export function Clocks({ me, partner }: { me: Person; partner: Person }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  const mascots = mascotsFor(me.timeZone, partner.timeZone);
  const rows = [
    { who: "You", person: me, mascot: mascots.viewer },
    { who: partner.displayName, person: partner, mascot: mascots.partner },
  ];

  return (
    <div>
      <dl className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
        {rows.map(({ who, person, mascot }) => {
          const reading = now === null ? null : readClock(now, person.timeZone);
          return (
            <div key={who} className="flex items-center gap-3 rounded-surface bg-surface/65 px-3.5 py-3 ring-1 ring-surface/80 sm:px-4">
              <MascotBadge kind={mascot} size={44} className="bg-surface" />
              <dt className="min-w-0 flex-1 leading-tight">
                <span className="block truncate font-bold">{who}</span>
                <span className="block truncate text-sm text-wave-text">
                  {placeFor(person.timeZone)}
                  {reading ? `, ${capitalize(reading.weekday)}` : ""}
                </span>
              </dt>
              <dd className="text-[1.75rem] leading-none font-extrabold tracking-[-0.03em] tabular-nums sm:text-[2rem]">
                {reading?.time ?? "--:--"}
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-3 text-[0.9375rem] font-medium text-wave-text" data-testid="time-difference">
        {now === null
          ? " "
          : `${partner.displayName} is ${describeTimeDifference(minutesAhead(now, me.timeZone, partner.timeZone))}.`}
      </p>
    </div>
  );
}

/** Same footprint as the clocks while the account loads. */
export function ClocksSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
        <div className="h-[70px] rounded-surface bg-surface/50" />
        <div className="h-[70px] rounded-surface bg-surface/50" />
      </div>
      <p className="mt-3 h-6" />
    </div>
  );
}
