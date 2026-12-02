"use client";

import { useEffect, useState } from "react";
import { describeTimeDifference, minutesAhead, readClock } from "@/domain/time/clock";

interface Person {
  displayName: string;
  timeZone: string;
}

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const city = (tz: string) => (tz.split("/").pop() ?? tz).replace(/_/g, " ");

/** Both people's current local time, ticking. Rendered after mount to avoid a server/client time mismatch. */
export function Clocks({ me, partner }: { me: Person; partner: Person }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 15_000);
    return () => clearInterval(id);
  }, []);

  const rows = [
    { who: "You", person: me, dot: "bg-marigold" },
    { who: partner.displayName, person: partner, dot: "bg-delft" },
  ];

  return (
    <div>
      <dl className="grid grid-cols-2 gap-3">
        {rows.map(({ who, person, dot }) => {
          const reading = now === null ? null : readClock(now, person.timeZone);
          return (
            <div key={who} className="rounded-xl bg-card p-4 ring-1 ring-foreground/[0.07]">
              <dt className="flex items-center gap-2 text-sm text-ink-muted">
                <span aria-hidden="true" className={`size-2.5 shrink-0 rounded-full ${dot}`} />
                <span className="truncate">{who}</span>
              </dt>
              <dd className="mt-1.5">
                <span className="block text-[2rem] leading-none font-semibold tracking-[-0.02em] tabular-nums">
                  {reading?.time ?? "--:--"}
                </span>
                <span className="mt-1.5 block text-sm text-ink-muted">
                  <span className="block">{reading ? capitalize(reading.weekday) : "\u00a0"}</span>
                  <span className="block truncate">{city(person.timeZone)}</span>
                </span>
              </dd>
            </div>
          );
        })}
      </dl>
      <p className="mt-3 text-[0.9375rem] text-ink-muted" data-testid="time-difference">
        {now === null
          ? " "
          : `${partner.displayName} is ${describeTimeDifference(minutesAhead(now, me.timeZone, partner.timeZone))}.`}
      </p>
    </div>
  );
}
