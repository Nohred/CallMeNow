import { expandScheduleToUtc, localDaysWindow, toLocalSpan } from "@/domain/time/expand";
import { commonFreeIntervals } from "@/domain/time/overlap";
import type { Interval } from "@/domain/time/intervals";
import { WEEKDAYS } from "@/domain/time/local";
import type { PersonSchedule } from "@/domain/schemas";
import { MascotBadge } from "@/components/illustrations";
import type { MascotKind } from "@/lib/mascot";

/*
 * Illustration for the placeholder home page. It is computed with the real
 * time zone core (no hand-written offsets): both people awake 07:00–23:00 on
 * their own clocks, on a fixed winter Monday, drawn on the clock in Mexico.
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
  { key: "mx", label: "Mexico", mascot: "dino" as MascotKind, intervals: expandScheduleToUtc(mexico, day) },
  { key: "nl", label: "Netherlands", mascot: "fish" as MascotKind, intervals: expandScheduleToUtc(amsterdam, day) },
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
    <figure>
      <div aria-hidden="true" className="grid grid-cols-[7.25rem_1fr] items-center gap-x-3 gap-y-3">
        {rows.map((row) => (
          <Row key={row.key} label={row.label} mascot={row.mascot}>
            {row.intervals.map((i) => (
              <span
                key={i.start}
                className="absolute inset-y-0 rounded-cell bg-primary/25"
                style={{ left: `${toBar(i).left}%`, width: `${toBar(i).width}%` }}
              />
            ))}
          </Row>
        ))}

        <Row label="Both" strong>
          <span
            className="overlap-reveal absolute inset-y-0 rounded-cell bg-both-500 ring-1 ring-inset ring-both-700/45"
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

      <figcaption className="mt-6 max-w-[34rem] text-[0.9375rem] leading-relaxed text-ink-muted">
        If you are both awake from 07:00 to 23:00, on a winter weekday you share{" "}
        <strong className="font-sans font-semibold text-foreground tabular-nums">{mxSpan}</strong> in Mexico,
        which is <strong className="font-sans font-semibold text-foreground tabular-nums">{nlSpan}</strong> in the
        Netherlands. When the Netherlands moves to summer time, CallMeNow shifts it for you.
      </figcaption>
    </figure>
  );
}

function Row({
  label,
  strong,
  mascot,
  children,
}: {
  label: string;
  strong?: boolean;
  mascot?: MascotKind;
  children: React.ReactNode;
}) {
  return (
    <>
      <span className={`flex items-center gap-2 text-sm ${strong ? "font-bold text-both-700" : "font-medium text-ink-muted"}`}>
        {mascot ? <MascotBadge kind={mascot} size={26} /> : <span className="size-[26px]" />}
        {label}
      </span>
      <div className="relative h-6 rounded-cell bg-[repeating-linear-gradient(90deg,var(--rule)_0_1px,transparent_1px_calc(100%/24))] bg-background ring-1 ring-inset ring-rule">
        {children}
      </div>
    </>
  );
}
