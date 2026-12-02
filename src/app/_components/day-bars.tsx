import { expandScheduleToUtc, localDaysWindow, toLocalSpan } from "@/domain/time/expand";
import { commonFreeIntervals } from "@/domain/time/overlap";
import type { Interval } from "@/domain/time/intervals";
import { WEEKDAYS } from "@/domain/time/local";
import type { PersonSchedule } from "@/domain/schemas";

/*
 * Illustration for the placeholder home page. It is computed with the real
 * time zone core (no hand-written offsets): both people awake 07:00–23:00 on
 * their own clocks, on a fixed winter Monday, drawn on the Mexico City clock.
 */

const EXAMPLE_DATE = "2027-01-11";
const awake = (timeZone: string): PersonSchedule => ({
  timeZone,
  weeklyRules: WEEKDAYS.map((weekday) => ({ weekday, start: "07:00", end: "23:00", status: "free" })),
  overrides: [],
});

const mexico = awake("America/Mexico_City");
const amsterdam = awake("Europe/Amsterdam");
const day = localDaysWindow(EXAMPLE_DATE, 1, mexico.timeZone);

const toBar = (i: Interval) => ({
  left: ((i.start - day.start) / (day.end - day.start)) * 100,
  width: ((i.end - i.start) / (day.end - day.start)) * 100,
});

const rows = [
  { key: "mx", label: "Mexico City", color: "bg-marigold", intervals: expandScheduleToUtc(mexico, day) },
  { key: "nl", label: "Amsterdam", color: "bg-delft", intervals: expandScheduleToUtc(amsterdam, day) },
];
const both = commonFreeIntervals(mexico, amsterdam, day, 30)[0];

const span = (i: Interval, tz: string) => {
  const s = toLocalSpan(i, tz);
  return `${s.startTime}–${s.endTime}`;
};

const TICKS = [0, 6, 12, 18, 24];

export function DayBars() {
  if (!both) return null;
  const mxSpan = span(both, mexico.timeZone);
  const nlSpan = span(both, amsterdam.timeZone);

  return (
    <figure className="mt-9">
      <div aria-hidden="true" className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-2.5">
        {rows.map((row) => (
          <Row key={row.key} label={row.label}>
            {row.intervals.map((i) => (
              <span
                key={i.start}
                className={`absolute inset-y-0 rounded-[3px] ${row.color}`}
                style={{ left: `${toBar(i).left}%`, width: `${toBar(i).width}%` }}
              />
            ))}
          </Row>
        ))}

        <Row label="Both" strong>
          <span
            className="overlap-reveal absolute inset-y-0 rounded-[3px] bg-both"
            style={{ left: `${toBar(both).left}%`, width: `${toBar(both).width}%` }}
          />
        </Row>

        <span />
        <div className="relative h-4 text-[0.6875rem] tabular-nums text-ink-muted">
          {TICKS.map((h) => (
            <span
              key={h}
              className="absolute top-0 -translate-x-1/2 first:translate-x-0 last:-translate-x-full"
              style={{ left: `${(h / 24) * 100}%` }}
            >
              {String(h).padStart(2, "0")}
            </span>
          ))}
        </div>
      </div>

      <figcaption className="mt-5 max-w-[30rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        If you are both awake from 07:00 to 23:00, on a winter weekday you share{" "}
        <strong className="font-sans font-semibold text-foreground tabular-nums">{mxSpan}</strong> in Mexico City,
        which is <strong className="font-sans font-semibold text-foreground tabular-nums">{nlSpan}</strong> in
        Amsterdam. When the Netherlands moves to summer time, CallMeNow shifts it for you.
      </figcaption>
    </figure>
  );
}

function Row({ label, strong, children }: { label: string; strong?: boolean; children: React.ReactNode }) {
  return (
    <>
      <span className={`text-sm ${strong ? "font-semibold text-foreground" : "text-ink-muted"}`}>{label}</span>
      <div className="relative h-5 rounded-[3px] bg-[repeating-linear-gradient(90deg,var(--rule)_0_1px,transparent_1px_calc(100%/24))] bg-white/70 ring-1 ring-inset ring-[var(--rule)]">
        {children}
      </div>
    </>
  );
}
