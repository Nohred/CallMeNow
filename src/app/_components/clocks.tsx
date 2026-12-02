"use client";

import { useEffect, useState } from "react";
import { MascotBadge } from "@/components/illustrations";
import { describeTimeDifference, minutesAhead, readClock } from "@/domain/time/clock";
import { mascotsFor } from "@/lib/mascot";
import { placeFor } from "@/lib/place";
import { DayPartIcon, GREETING, dayPart } from "./day-part";

interface Person {
  displayName: string;
  timeZone: string;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Both people's current local time, ticking, for the wave header. Each person
 * has their name, mascot, country and part of the day. With `greet`, a
 * greeting on my clock goes above. Rendered after mount to avoid a
 * server/client time mismatch.
 */
export function Clocks({ me, partner, greet = false }: { me: Person; partner: Person; greet?: boolean }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  const mascots = mascotsFor(me.timeZone, partner.timeZone);
  const rows = [
    { who: me.displayName, you: true, person: me, mascot: mascots.viewer },
    { who: partner.displayName, you: false, person: partner, mascot: mascots.partner },
  ];

  return (
    <div>
      {greet && (
        <p className="mb-1 text-[0.9375rem] font-semibold text-wave-text" data-testid="greeting">
          {now === null ? " " : `${GREETING[dayPart(readHour(now, me.timeZone))]}, ${me.displayName}`}
        </p>
      )}
      <dl className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
        {rows.map(({ who, you, person, mascot }) => {
          const reading = now === null ? null : readClock(now, person.timeZone);
          const part = now === null ? null : dayPart(readHour(now, person.timeZone));
          return (
            <div key={who} className="flex items-center gap-3 rounded-surface bg-surface/65 px-3.5 py-3 ring-1 ring-surface/80 sm:px-4">
              <MascotBadge kind={mascot} size={44} className="bg-surface" />
              <dt className="min-w-0 flex-1 leading-tight">
                <span className="flex items-center gap-1.5 truncate font-bold">
                  {who}
                  {you && <span className="rounded-full bg-surface px-1.5 py-px text-[0.6875rem] font-semibold text-wave-text">you</span>}
                </span>
                <span className="block truncate text-sm text-wave-text">
                  {placeFor(person.timeZone)}
                  {reading ? `, ${capitalize(reading.weekday)}` : ""}
                </span>
                <span className="mt-0.5 flex items-center gap-1 text-[0.8125rem] text-wave-text">
                  {part ? (
                    <>
                      <DayPartIcon part={part} />
                      {capitalize(part)}{you ? " for you" : " there"}
                    </>
                  ) : (
                    " "
                  )}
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

function readHour(now: number, zone: string): number {
  return Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(now));
}

/** Same footprint as the clocks while the account loads. */
export function ClocksSkeleton() {
  return (
    <div aria-hidden="true">
      <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-4">
        <div className="h-[88px] rounded-surface bg-surface/50" />
        <div className="h-[88px] rounded-surface bg-surface/50" />
      </div>
      <p className="mt-3 h-6" />
    </div>
  );
}
