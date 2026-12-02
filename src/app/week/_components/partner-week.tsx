"use client";

import { cn } from "cn";
import { DateTime } from "luxon";
import { useState } from "react";
import { windowLabel, type PersonDay } from "@/app/_components/heatmap/model";
import { surfaceClass } from "@/app/_components/styles";
import { StatusGlyph, statusCell } from "./painter";

const pad = (n: number) => String(n).padStart(2, "0");
const WORDS = { free: "free", busy: "busy", sleep: "asleep", unmarked: "not marked", skipped: "skipped (clocks go forward)" } as const;

/**
 * The partner's week (typical week + exceptions), read-only, on the viewer's
 * clock. 14 days from today, 7 at a time, with their dates.
 */
export function PartnerWeek({ name, place, days, today }: { name: string; place: string; days: PersonDay[]; today: string }) {
  const [week, setWeek] = useState(0);
  const shown = days.slice(week * 7, week * 7 + 7);
  const label = windowLabel(shown[0]!.date, shown.length);
  const template = { gridTemplateColumns: `2.75rem repeat(${shown.length}, minmax(0, 1fr))` };
  return (
    <section aria-labelledby="partner-week" className={cn(surfaceClass, "-mx-2 px-3 py-5 shadow-rest sm:mx-0 sm:p-7")}>
      <div className="flex flex-wrap items-end justify-between gap-3 px-1 sm:px-0">
        <div>
          <h2 id="partner-week" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
            {name}’s week, on your clock
          </h2>
          <p className="mt-0.5 text-sm text-ink-muted">Converted to your time, {place}. Read-only.</p>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 tabular-nums" data-testid="window-label">
            <span className="text-[0.9375rem] font-bold text-primary">{label.month}</span>
            <span className="text-sm text-ink-muted">{label.range}</span>
          </p>
        </div>
        <div role="group" aria-label="Week" className="flex rounded-control bg-secondary p-1 text-sm font-semibold">
          {["Next 7 days", "7 days after"].map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={week === i}
              onClick={() => setWeek(i)}
              className="inline-flex min-h-9 items-center rounded-[9px] px-3 text-ink-muted outline-none focus-visible:ring-3 focus-visible:ring-ring/40 aria-pressed:bg-surface aria-pressed:text-ink aria-pressed:shadow-rest"
            >
              {label}
            </button>
          ))}
        </div>
      </div>
      <div role="table" className="mt-4" aria-label={`${name}’s week on your clock`}>
        <div role="rowgroup" className="sticky top-0 z-10 bg-surface">
          <div role="row" className="grid gap-x-[3px] pb-1" style={template}>
            <div role="columnheader" className="sr-only">
              Hour
            </div>
            {shown.map((day) => {
              const dt = DateTime.fromISO(day.date);
              const isToday = day.date === today;
              return (
                <div
                  key={day.date}
                  role="columnheader"
                  className={cn("flex flex-col items-center rounded-[8px] py-1 leading-tight", isToday && "bg-both-50 text-both-700")}
                >
                  <span className="text-[0.8125rem] font-bold">{isToday ? "Today" : dt.toFormat("ccc")}</span>
                  <span
                    className={cn(
                      "text-[0.6875rem] tabular-nums",
                      isToday ? "font-semibold" : dt.day === 1 ? "font-bold text-primary" : "font-normal text-ink-muted",
                    )}
                  >
                    {dt.toFormat("d LLL")}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
        <div role="rowgroup">
          {Array.from({ length: 24 }, (_, h) => (
            <div role="row" key={h} className="grid gap-x-[3px] pb-[3px]" style={template}>
              <div role="rowheader" className="pr-1.5 text-right text-[0.6875rem] leading-none font-semibold text-ink-muted tabular-nums">
                {pad(h)}:00
              </div>
              {shown.map((day) => {
                const cell = day.cells[h]!;
                return (
                  <div
                    role="cell"
                    key={day.date}
                    data-status={cell.status}
                    className={statusCell(cell.status, "grid h-6 place-items-center")}
                  >
                    <span className="sr-only">
                      {DateTime.fromISO(day.date).toFormat("cccc d LLLL")} {pad(h)}:00: {WORDS[cell.status]}
                      {cell.repeated ? ", this hour happens twice" : ""}
                    </span>
                    <StatusGlyph status={cell.status} />
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
