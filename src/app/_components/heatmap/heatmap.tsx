"use client";

import { cn } from "cn";
import { DateTime } from "luxon";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MascotBadge } from "@/components/illustrations";
import type { LocalDate } from "@/domain/schemas";
import type { MascotKind } from "@/lib/mascot";
import { inPlace, placeFor } from "@/lib/place";
import { surfaceClass } from "../styles";
import { BothFreeBanner } from "./both-free-banner";
import { CellGlyph, cellSurface, kindOf } from "./cell-style";
import { Legend } from "./legend";
import {
  buildHeatmapWeek,
  formatSlot,
  otherClockHours,
  windowLabel,
  type HeatmapCell,
  type PersonStatus,
  type StatusInterval,
  type TimeSpan,
} from "./model";

export type HeatmapClock = "viewer" | "partner";

export interface HeatmapPerson {
  /** "You" for the viewer, the display name for the partner. */
  name: string;
  timeZone: string;
  mascot: MascotKind;
  intervals: StatusInterval[];
}

const NO_CALLS: TimeSpan[] = [];
const pad = (n: number) => String(n).padStart(2, "0");

const STATUS_WORDS: Record<PersonStatus, string> = {
  free: "free",
  busy: "busy",
  sleep: "asleep",
  unmarked: "not marked",
};

function headline(cell: HeatmapCell, viewer: HeatmapPerson, partner: HeatmapPerson): string {
  switch (cell.state) {
    case "both":
      return cell.best ? "Both free, part of a long stretch" : cell.partial ? "Both free for part of this hour" : "Both free";
    case "one":
      return cell.viewer === "free" ? `Only ${viewer.name === "You" ? "you are" : `${viewer.name} is`} free` : `Only ${partner.name} is free`;
    case "busy":
      return "Busy";
    case "asleep":
      return "Asleep";
    case "booked":
      return "Call booked";
    case "skipped":
      return "This hour is skipped: clocks go forward";
    default:
      return "Not marked yet";
  }
}

/**
 * The weekly heatmap: 7 days × 24 hours on one person's clock. Rows are days
 * (sticky labels with their dates), columns are hours (the grid scrolls
 * sideways on phones). Hover, focus or tap a cell to see the slot on both
 * clocks. With a start date per clock, the 7 days begin on that person's
 * today ("rolling" window); with one date, the same dates are used for both.
 */
export function Heatmap({
  viewer,
  partner,
  calls = NO_CALLS,
  weekStart: firstWeek,
  title = "Your week",
  weeks = 1,
  onBook,
  bannerOnlyNow = false,
  clock: controlledClock,
  onClockChange,
}: {
  /** Which clock the grid is drawn on; uncontrolled when omitted. */
  clock?: HeatmapClock;
  onClockChange?: (clock: HeatmapClock) => void;
  /** How many consecutive weeks can be paged through (This week / Next week). */
  weeks?: number;
  /** When given, the slot details offer "Book a call" (and "Ask …") for hours that haven't ended. */
  onBook?: (start: number, ask?: boolean) => void;
  bannerOnlyNow?: boolean;
  viewer: HeatmapPerson;
  partner: HeatmapPerson;
  calls?: TimeSpan[];
  /**
   * First day shown. One date: used on both clocks (fixed weeks). Per clock:
   * each person's today, so the window rolls from today on the clock shown.
   */
  weekStart: LocalDate | { viewer: LocalDate; partner: LocalDate };
  title?: string;
}) {
  const titleId = useId();
  const [week, setWeek] = useState(0);
  const [ownClock, setOwnClock] = useState<HeatmapClock>("viewer");
  const clock = controlledClock ?? ownClock;
  const setClock = (next: HeatmapClock) => {
    setOwnClock(next);
    onClockChange?.(next);
  };
  const rolling = typeof firstWeek !== "string";
  const firstDay = typeof firstWeek === "string" ? firstWeek : firstWeek[clock];
  const weekStart = useMemo(() => DateTime.fromISO(firstDay, { zone: "utc" }).plus({ weeks: week }).toISODate()!, [firstDay, week]);
  const label = windowLabel(weekStart, 7);
  const displayZone = clock === "viewer" ? viewer.timeZone : partner.timeZone;
  const otherZone = clock === "viewer" ? partner.timeZone : viewer.timeZone;

  const days = useMemo(
    () =>
      buildHeatmapWeek({ weekStart, zone: displayZone, viewer: viewer.intervals, partner: partner.intervals, calls }),
    [weekStart, displayZone, viewer.intervals, partner.intervals, calls],
  );
  const viewerDays = useMemo(
    () =>
      clock === "viewer"
        ? days
        : buildHeatmapWeek({
            weekStart: typeof firstWeek === "string" ? weekStart : DateTime.fromISO(firstWeek.viewer, { zone: "utc" }).plus({ weeks: week }).toISODate()!,
            zone: viewer.timeZone,
            viewer: viewer.intervals,
            partner: partner.intervals,
            calls,
          }),
    [clock, days, weekStart, firstWeek, week, viewer.timeZone, viewer.intervals, partner.intervals, calls],
  );
  const other = useMemo(() => otherClockHours(days, displayZone, otherZone), [days, displayZone, otherZone]);
  const hasUnmarked = useMemo(() => days.some((d) => d.cells.some((c) => c.state === "unmarked")), [days]);

  // The current instant is client-only (no server/client mismatch); it ticks every minute.
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    tick();
    const id = setInterval(tick, 60_000);
    return () => clearInterval(id);
  }, []);
  const nowCell = useMemo(() => {
    if (now === null) return null;
    for (const day of days) for (const c of day.cells) if (c.start <= now && now < c.end) return c;
    return null;
  }, [days, now]);

  // Roving focus and the open slot.
  const [focus, setFocus] = useState<{ day: number; hour: number }>({ day: 0, hour: 0 });
  const [open, setOpen] = useState<{ day: number; hour: number; pinned: boolean } | null>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const popRef = useRef<HTMLDivElement>(null);

  const cellEl = useCallback(
    (day: number, hour: number) =>
      scrollerRef.current?.querySelector<HTMLElement>(`[data-cell="${day}-${hour}"]`) ?? null,
    [],
  );

  // Start on the current hour: focus target, and scrolled into view on narrow screens.
  const scrolledOnce = useRef(false);
  useEffect(() => {
    if (!nowCell || scrolledOnce.current) return;
    scrolledOnce.current = true;
    setFocus({ day: nowCell.day, hour: nowCell.hour });
    const scroller = scrollerRef.current;
    const el = cellEl(nowCell.day, nowCell.hour);
    if (scroller && el && scroller.scrollWidth > scroller.clientWidth) {
      scroller.scrollLeft = Math.max(0, el.offsetLeft - 56 - el.offsetWidth * 2);
    }
  }, [nowCell, cellEl]);

  // Place the slot details next to the open cell (measured in the DOM, so written straight to its style).
  useLayoutEffect(() => {
    const pop = popRef.current;
    const card = cardRef.current;
    const el = open ? cellEl(open.day, open.hour) : null;
    if (!pop || !card || !el) return;
    const c = card.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const center = r.left - c.left + r.width / 2;
    const left = Math.min(Math.max(center, pop.offsetWidth / 2 + 8), c.width - pop.offsetWidth / 2 - 8);
    const below = r.top - c.top < pop.offsetHeight + 16;
    pop.style.left = `${left}px`;
    pop.style.top = `${below ? r.bottom - c.top + 8 : r.top - c.top - 8}px`;
    pop.style.translate = below ? "-50% 0" : "-50% -100%";
    pop.style.visibility = "visible";
  }, [open, cellEl, days]);

  // Close on Esc, on outside tap, and when the grid scrolls.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (popRef.current?.contains(t) || scrollerRef.current?.contains(t)) return;
      setOpen(null);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  function move(day: number, hour: number) {
    const d = Math.min(Math.max(day, 0), days.length - 1);
    const h = Math.min(Math.max(hour, 0), 23);
    setFocus({ day: d, hour: h });
    setOpen((o) => (o ? { day: d, hour: h, pinned: o.pinned } : o));
    const el = cellEl(d, h);
    el?.focus();
    el?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent, cell: HeatmapCell) {
    const keys: Record<string, [number, number]> = {
      ArrowRight: [cell.day, cell.hour + 1],
      ArrowLeft: [cell.day, cell.hour - 1],
      ArrowDown: [cell.day + 1, cell.hour],
      ArrowUp: [cell.day - 1, cell.hour],
      Home: [cell.day, 0],
      End: [cell.day, 23],
    };
    const target = keys[e.key];
    if (target) {
      e.preventDefault();
      move(target[0], target[1]);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      setOpen((o) => (o?.pinned && o.day === cell.day && o.hour === cell.hour ? null : { day: cell.day, hour: cell.hour, pinned: true }));
    }
  }

  const displayPerson = clock === "viewer" ? viewer : partner;
  const otherPerson = clock === "viewer" ? partner : viewer;
  const openCell = open ? days[open.day]?.cells[open.hour] : null;
  const todayIndex = nowCell?.day ?? (now === null ? -1 : days.findIndex((d) => d.date === DateTime.fromMillis(now, { zone: displayZone }).toISODate()));

  return (
    <div className="space-y-5">
      <BothFreeBanner days={viewerDays} now={now} viewer={viewer} partner={partner} onlyNow={bannerOnlyNow} />

      <section
        ref={cardRef}
        aria-labelledby={titleId}
        className={cn(surfaceClass, "relative -mx-2 px-3 pt-5 pb-4 shadow-float sm:mx-0 sm:px-7 sm:pt-7 sm:pb-6")}
      >
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 px-1 sm:px-0">
          <div>
            <h2 id={titleId} className="text-[1.1875rem] font-bold tracking-[-0.01em] sm:text-[1.375rem]">
              {title}
            </h2>
            <p className="mt-0.5 max-w-[60ch] text-sm text-ink-muted">
              7 days × 24 hours on {displayPerson.name === "You" ? "your" : `${displayPerson.name}’s`} clock, {inPlace(displayZone)}. Tap
              an hour to see it on both clocks.
            </p>
            <p className="mt-2 flex flex-wrap items-baseline gap-x-2 tabular-nums" data-testid="window-label">
              <span className="text-[0.9375rem] font-bold text-primary">{label.month}</span>
              <span className="text-sm text-ink-muted">{label.range}</span>
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
          {weeks > 1 && (
            <div role="group" aria-label="Week" className="flex rounded-control bg-secondary p-1 text-sm font-semibold">
              {Array.from({ length: weeks }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  aria-pressed={week === i}
                  onClick={() => {
                    setWeek(i);
                    setOpen(null);
                  }}
                  className="inline-flex min-h-9 items-center rounded-[9px] px-3 text-ink-muted transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-rest"
                >
                  {rolling
                    ? i === 0
                      ? "Next 7 days"
                      : i === 1
                        ? "7 days after"
                        : `Days ${i * 7 + 1}–${i * 7 + 7}`
                    : i === 0
                      ? "This week"
                      : i === 1
                        ? "Next week"
                        : `In ${i} weeks`}
                </button>
              ))}
            </div>
          )}
          <div role="group" aria-label="Show on whose clock" className="flex rounded-control bg-secondary p-1 text-sm font-semibold">
            {(["viewer", "partner"] as const).map((key) => {
              const person = key === "viewer" ? viewer : partner;
              return (
                <button
                  key={key}
                  type="button"
                  aria-pressed={clock === key}
                  onClick={() => {
                    setClock(key);
                    setOpen(null);
                  }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-[9px] py-1 pr-3 pl-1.5 text-left text-ink-muted transition-colors duration-150 outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-rest"
                >
                  <MascotBadge kind={person.mascot} size={26} />
                  <span className="leading-tight">
                    <span className="block">{key === "viewer" ? "My clock" : `${partner.name}’s clock`}</span>
                    <span className="block text-[0.75rem] font-normal">{placeFor(person.timeZone)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          </div>
        </div>

        <div className="mt-4 border-t border-rule px-1 pt-4 sm:px-0">
          <Legend
            people={[viewer, partner].map((p) => ({ name: p.name, timeZone: p.timeZone, mascot: p.mascot }))}
            showUnmarked={hasUnmarked}
          />
        </div>

        <div
          ref={scrollerRef}
          onScroll={() => open && setOpen(null)}
          className="mt-5 overflow-x-auto overscroll-x-contain pb-2 [scrollbar-width:thin]"
        >
          <div
            role="grid"
            aria-label={`${title}, on the clock ${inPlace(displayZone)}`}
            aria-rowcount={days.length + 1}
            aria-colcount={25}
            className="grid min-w-[804px] gap-y-[3px]"
          >
            <div role="row" className="grid grid-cols-[60px_repeat(24,minmax(28px,1fr))] gap-x-[3px] pb-1">
              <div role="columnheader" className="sticky left-0 z-10 flex flex-col justify-end bg-surface pr-1 text-[0.6875rem] leading-tight text-ink-muted">
                <span className="flex items-center gap-1 font-semibold text-ink">
                  <MascotBadge kind={displayPerson.mascot} size={16} className="ring-0" />
                  {placeFor(displayZone).slice(0, 3)}
                </span>
                <span className="flex items-center gap-1">
                  <MascotBadge kind={otherPerson.mascot} size={16} className="ring-0" />
                  {placeFor(otherZone).slice(0, 3)}
                </span>
              </div>
              {Array.from({ length: 24 }, (_, h) => (
                <div
                  key={h}
                  role="columnheader"
                  aria-label={`${pad(h)}:00`}
                  className={cn(
                    "flex flex-col items-center rounded-[8px] py-0.5 text-[0.6875rem] leading-tight tabular-nums",
                    nowCell?.hour === h && "bg-primary/8",
                  )}
                >
                  <span className={cn("font-bold", nowCell?.hour === h ? "text-primary" : "text-ink")}>{pad(h)}</span>
                  <span className="text-ink-muted">{other.hours[h] === null ? "–" : pad(other.hours[h]!)}</span>
                </div>
              ))}
            </div>

            {days.map((day, d) => {
              const isToday = d === todayIndex;
              const dt = DateTime.fromISO(day.date);
              return (
                <div
                  key={day.date}
                  role="row"
                  aria-current={isToday ? "date" : undefined}
                  className={cn(
                    "grid grid-cols-[60px_repeat(24,minmax(28px,1fr))] gap-x-[3px] rounded-control",
                    isToday && "bg-both-50 ring-1 ring-both-100",
                  )}
                >
                  <div
                    role="rowheader"
                    aria-label={`${dt.toFormat("cccc d LLLL")}${isToday ? ", today" : ""}`}
                    className={cn(
                      "sticky left-0 z-10 flex flex-col justify-center rounded-l-control py-1 pr-1 pl-1.5 leading-tight",
                      isToday ? "bg-both-50" : "bg-surface",
                    )}
                  >
                    <span className={cn("text-[0.8125rem]", isToday ? "font-extrabold text-both-700" : "font-semibold")}>
                      {isToday ? "Today" : dt.toFormat("ccc")}
                    </span>
                    <span
                      className={cn(
                        "text-[0.6875rem] tabular-nums",
                        dt.day === 1 && d > 0 ? "font-bold text-primary" : isToday ? "font-semibold text-both-700" : "text-ink-muted",
                      )}
                    >
                      {dt.toFormat("d LLL")}
                    </span>
                  </div>
                  {day.cells.map((cell) => {
                    const kind = kindOf(cell);
                    const isFocus = focus.day === d && focus.hour === cell.hour;
                    const isOpen = open?.day === d && open.hour === cell.hour;
                    const isNow = nowCell === cell;
                    const label = [
                      `${dt.toFormat("cccc")} ${pad(cell.hour)}:00`,
                      headline(cell, viewer, partner),
                      cell.state === "skipped" ? null : `${formatSlot(cell, otherZone)} ${inPlace(otherZone)}`,
                      cell.repeated ? "This hour happens twice: clocks go back" : null,
                    ]
                      .filter(Boolean)
                      .join(". ");
                    return (
                      <div
                        key={cell.hour}
                        role="gridcell"
                        data-cell={`${d}-${cell.hour}`}
                        data-state={kind}
                        tabIndex={isFocus ? 0 : -1}
                        aria-label={label}
                        aria-selected={isOpen}
                        onKeyDown={(e) => onKeyDown(e, cell)}
                        onFocus={() => {
                          setFocus({ day: d, hour: cell.hour });
                          setOpen((o) => (o?.pinned ? { day: d, hour: cell.hour, pinned: true } : { day: d, hour: cell.hour, pinned: false }));
                        }}
                        onBlur={() => setOpen((o) => (o && !o.pinned ? null : o))}
                        onPointerEnter={(e) => e.pointerType === "mouse" && !open?.pinned && setOpen({ day: d, hour: cell.hour, pinned: false })}
                        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen((o) => (o && !o.pinned ? null : o))}
                        onClick={() => {
                          setFocus({ day: d, hour: cell.hour });
                          setOpen((o) => (o?.pinned && isOpen ? null : { day: d, hour: cell.hour, pinned: true }));
                        }}
                        className={cellSurface(
                          kind,
                          cn(
                            "relative h-9 cursor-pointer outline-none select-none sm:h-10",
                            "hover:ring-2 hover:ring-primary/45 focus-visible:ring-[3px] focus-visible:ring-primary",
                            isOpen && "ring-[3px] ring-primary",
                            (kind === "both" || kind === "best") && "anim-fill",
                          ),
                        )}
                        style={{ "--fill-order": d + cell.hour } as React.CSSProperties}
                      >
                        <CellGlyph kind={kind} size={kind === "one" ? 10 : 12} />
                        {cell.repeated && (
                          <span aria-hidden="true" className="absolute top-0.5 right-0.5 text-[0.5625rem] leading-none font-bold">
                            ×2
                          </span>
                        )}
                        {isNow && now !== null && (
                          <span
                            aria-hidden="true"
                            className="pointer-events-none absolute -inset-y-1 w-0.5 rounded-full bg-primary"
                            style={{ left: `${((now - cell.start) / (cell.end - cell.start)) * 100}%` }}
                          >
                            <span className="absolute -top-1 left-1/2 size-1.5 -translate-x-1/2 rounded-full bg-primary ring-2 ring-surface" />
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {other.shifts && (
          <p className="mt-3 px-1 text-sm text-ink-muted sm:px-0">
            The clocks change this week, so the gap between you shifts by an hour. The small numbers under each hour
            are for {DateTime.fromISO(days[0]!.date).toFormat("cccc")}; tap an hour for exact times.
          </p>
        )}

        {openCell && (
          <div
            ref={popRef}
            // With a "Book a call" button inside, it is a small non-modal dialog rather than a tooltip.
            role={onBook ? "dialog" : "tooltip"}
            aria-label={onBook ? "Slot details" : undefined}
            key={`${open?.day}-${open?.hour}`}
            className="anim-rise pointer-events-auto invisible absolute top-0 left-0 z-20 w-[17.5rem] max-w-[calc(100%-1rem)] rounded-control bg-surface p-3.5 text-sm shadow-float ring-1 ring-outline/10"
          >
            <SlotDetails
              cell={openCell}
              viewer={viewer}
              partner={partner}
              onBook={onBook && now !== null && openCell.end > now && openCell.state !== "skipped" ? (ask) => onBook(Math.max(openCell.start, roundUp(now)), ask) : undefined}
            />
          </div>
        )}
      </section>
    </div>
  );
}

/** The next quarter hour at or after `ms`. */
function roundUp(ms: number): number {
  const q = 15 * 60_000;
  return Math.ceil(ms / q) * q;
}

function SlotDetails({
  cell,
  viewer,
  partner,
  onBook,
}: {
  cell: HeatmapCell;
  viewer: HeatmapPerson;
  partner: HeatmapPerson;
  onBook?: (ask: boolean) => void;
}) {
  const kind = kindOf(cell);
  return (
    <div>
      <p className="flex items-center gap-2 font-bold">
        <span className={cellSurface(kind, "size-5")}>
          <CellGlyph kind={kind} size={10} />
        </span>
        {headline(cell, viewer, partner)}
      </p>
      {cell.state !== "skipped" && (
        <ul className="mt-2.5 space-y-2">
          {[
            { person: viewer, status: cell.viewer },
            { person: partner, status: cell.partner },
          ].map(({ person, status }) => (
            <li key={person.name} className="flex items-center gap-2.5">
              <MascotBadge kind={person.mascot} size={28} />
              <span className="min-w-0 flex-1 leading-tight">
                <span className="block font-semibold tabular-nums">{formatSlot(cell, person.timeZone)}</span>
                <span className="block text-[0.8125rem] text-ink-muted">
                  {person.name} {inPlace(person.timeZone)}, {STATUS_WORDS[status]}
                </span>
              </span>
            </li>
          ))}
        </ul>
      )}
      {cell.repeated && <p className="mt-2 text-[0.8125rem] text-ink-muted">Clocks go back tonight, so this hour happens twice.</p>}
      {onBook && (
        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => onBook(false)}
            className="inline-flex h-11 items-center justify-center rounded-control bg-primary px-2 text-[0.9375rem] font-semibold text-primary-foreground outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            {cell.state === "booked" ? "Book another" : "Book a call"}
          </button>
          <button
            type="button"
            onClick={() => onBook(true)}
            className="inline-flex h-11 items-center justify-center rounded-control bg-secondary px-2 text-[0.9375rem] font-semibold text-ink outline-none focus-visible:ring-3 focus-visible:ring-ring/40"
          >
            Ask {partner.name}
          </button>
        </div>
      )}
    </div>
  );
}
