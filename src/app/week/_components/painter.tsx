"use client";

import { cn } from "cn";
import { useRef, useState } from "react";
import type { DayHours } from "@/domain/availability/grid";
import type { AvailabilityStatus } from "@/domain/schemas";
import { CellGlyph, cellSurface } from "@/app/_components/heatmap/cell-style";

export type Tool = AvailabilityStatus;

export interface PainterColumn {
  key: string;
  /** Short label in the sticky header, e.g. "Mon". */
  label: string;
  /** Full name for screen readers, e.g. "Monday". */
  name: string;
  sub?: string;
  highlight?: boolean;
}

const pad = (n: number) => String(n).padStart(2, "0");
export const STATUS_LABEL: Record<AvailabilityStatus, string> = { free: "free", busy: "busy", sleep: "asleep" };

export function statusCell(status: AvailabilityStatus | "unmarked" | "skipped", className?: string) {
  if (status === "free") return cn("rounded-cell bg-surface ring-1 ring-inset ring-input", className);
  if (status === "busy") return cellSurface("busy", cn("ring-1 ring-inset ring-one-free-ring/60", className));
  if (status === "sleep") return cellSurface("asleep", cn("ring-1 ring-inset ring-one-free-ring/40", className));
  return cellSurface(status, className);
}

export function StatusGlyph({ status }: { status: AvailabilityStatus | "unmarked" | "skipped" }) {
  if (status === "sleep") return <CellGlyph kind="asleep" size={12} />;
  if (status === "busy")
    return (
      <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true" focusable="false" className="text-ink-muted">
        <rect x="2" y="4" width="8" height="5.5" rx="1" fill="none" stroke="currentColor" strokeWidth="1.3" />
        <path d="M4.5 4V3h3v1" fill="none" stroke="currentColor" strokeWidth="1.3" />
      </svg>
    );
  return null;
}

/**
 * The painting grid: one column per day, 24 one-hour rows, on the owner's
 * clock. Tap a cell to paint it; drag to paint a rectangle (several days and
 * hours at once). Starting on a cell that already has the tool's status
 * erases instead. Works with touch, mouse and pen (Pointer Events), and with
 * the keyboard: arrows move, Space paints, Shift+arrow paints as it moves.
 * Only the cells block scrolling (touch-action: none); the hour labels on the
 * left scroll the page.
 */
export function Painter({
  label,
  columns,
  value,
  saved,
  tool,
  onChange,
}: {
  label: string;
  columns: PainterColumn[];
  value: Record<string, DayHours>;
  /** Last saved value, to mark unsaved cells. */
  saved?: Record<string, DayHours>;
  tool: Tool;
  onChange: (next: Record<string, DayHours>) => void;
}) {
  const gridRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{
    pointerId: number;
    anchor: { c: number; h: number };
    last: { c: number; h: number };
    base: Record<string, DayHours>;
    paint: AvailabilityStatus;
  } | null>(null);
  const [focus, setFocus] = useState({ c: 0, h: 9 });

  const paintFor = (current: AvailabilityStatus) => (tool !== "free" && current === tool ? "free" : tool);

  function paintRect(
    base: Record<string, DayHours>,
    a: { c: number; h: number },
    b: { c: number; h: number },
    paint: AvailabilityStatus,
  ) {
    const next = { ...base };
    for (let c = Math.min(a.c, b.c); c <= Math.max(a.c, b.c); c++) {
      const key = columns[c]!.key;
      const hours = [...base[key]!];
      for (let h = Math.min(a.h, b.h); h <= Math.max(a.h, b.h); h++) hours[h] = paint;
      next[key] = hours;
    }
    return next;
  }

  /** The cell under a point, even when the sticky header or save bar is drawn over it. */
  function cellAt(x: number, y: number): { c: number; h: number } | null {
    const el = document
      .elementsFromPoint(x, y)
      .find((e): e is HTMLElement => e instanceof HTMLElement && e.dataset.paint !== undefined);
    if (!el || !gridRef.current?.contains(el)) return null;
    const [c, h] = el.dataset.paint!.split("-").map(Number) as [number, number];
    return { c, h };
  }

  // While dragging near the top or bottom of the screen, scroll so the drag can continue.
  const pointer = useRef<{ x: number; y: number } | null>(null);
  const frame = useRef<number | null>(null);
  function autoScroll() {
    frame.current = null;
    const p = pointer.current;
    if (!drag.current || !p) return;
    const zone = 96;
    const speed =
      p.y > window.innerHeight - zone * 1.6
        ? Math.min(14, (p.y - (window.innerHeight - zone * 1.6)) / 6)
        : p.y < zone
          ? -Math.min(14, (zone - p.y) / 6)
          : 0;
    if (speed === 0) return;
    window.scrollBy(0, speed);
    extendTo(p.x, p.y);
    frame.current = requestAnimationFrame(autoScroll);
  }

  function extendTo(x: number, y: number) {
    const d = drag.current;
    const cell = d && cellAt(x, y);
    if (!d || !cell || (cell.c === d.last.c && cell.h === d.last.h)) return;
    d.last = cell;
    onChange(paintRect(d.base, d.anchor, cell, d.paint));
  }

  function onPointerDown(e: React.PointerEvent) {
    if (e.button !== 0 || drag.current) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    e.preventDefault();
    gridRef.current?.setPointerCapture(e.pointerId);
    const paint = paintFor(value[columns[cell.c]!.key]![cell.h]!);
    drag.current = { pointerId: e.pointerId, anchor: cell, last: cell, base: value, paint };
    setFocus(cell);
    onChange(paintRect(value, cell, cell, paint));
  }

  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || d.pointerId !== e.pointerId) return;
    pointer.current = { x: e.clientX, y: e.clientY };
    extendTo(e.clientX, e.clientY);
    if (frame.current === null) frame.current = requestAnimationFrame(autoScroll);
  }

  function endDrag(e: React.PointerEvent) {
    if (drag.current?.pointerId !== e.pointerId) return;
    drag.current = null;
    pointer.current = null;
    gridRef.current?.querySelector<HTMLElement>(`[data-paint="${focus.c}-${focus.h}"]`)?.focus({ preventScroll: true });
  }

  function move(c: number, h: number, paint: boolean) {
    const next = { c: Math.min(Math.max(c, 0), columns.length - 1), h: Math.min(Math.max(h, 0), 23) };
    setFocus(next);
    if (paint) onChange(paintRect(value, next, next, tool));
    const el = gridRef.current?.querySelector<HTMLElement>(`[data-paint="${next.c}-${next.h}"]`);
    el?.focus();
    el?.scrollIntoView({ block: "nearest" });
  }

  function onKeyDown(e: React.KeyboardEvent, c: number, h: number) {
    const moves: Record<string, [number, number]> = {
      ArrowUp: [c, h - 1],
      ArrowDown: [c, h + 1],
      ArrowLeft: [c - 1, h],
      ArrowRight: [c + 1, h],
      Home: [c, 0],
      End: [c, 23],
    };
    const target = moves[e.key];
    if (target) {
      e.preventDefault();
      move(target[0], target[1], e.shiftKey);
    } else if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      const cell = { c, h };
      onChange(paintRect(value, cell, cell, paintFor(value[columns[c]!.key]![h]!)));
    }
  }

  return (
    <div
      ref={gridRef}
      role="grid"
      aria-label={label}
      aria-rowcount={25}
      aria-colcount={columns.length + 1}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      className="select-none"
    >
      <div role="row" className={cn("sticky top-0 z-10 grid gap-x-[3px] bg-surface pt-1 pb-1.5")} style={gridStyle(columns.length)}>
        <div role="columnheader" aria-label="Hour" />
        {columns.map((col) => (
          <div
            key={col.key}
            role="columnheader"
            aria-label={col.name}
            className={cn(
              "flex flex-col items-center rounded-[8px] py-1 leading-tight",
              col.highlight && "bg-both-50 text-both-700",
            )}
          >
            <span className="text-[0.8125rem] font-bold">{col.label}</span>
            {col.sub && <span className="text-[0.6875rem] text-ink-muted tabular-nums">{col.sub}</span>}
          </div>
        ))}
      </div>
      {Array.from({ length: 24 }, (_, h) => (
        <div key={h} role="row" className={cn("grid gap-x-[3px] pb-[3px]")} style={gridStyle(columns.length)}>
          <div
            role="rowheader"
            aria-label={`${pad(h)}:00`}
            className="flex items-start justify-end pr-1.5 text-[0.6875rem] leading-none font-semibold text-ink-muted tabular-nums"
          >
            {pad(h)}:00
          </div>
          {columns.map((col, c) => {
            const status = value[col.key]![h]!;
            const unsaved = saved && saved[col.key]?.[h] !== status;
            return (
              <div
                key={col.key}
                role="gridcell"
                data-paint={`${c}-${h}`}
                data-status={status}
                tabIndex={focus.c === c && focus.h === h ? 0 : -1}
                aria-label={`${col.name} ${pad(h)}:00 to ${pad(h + 1)}:00, ${STATUS_LABEL[status]}${unsaved ? ", not saved yet" : ""}`}
                onFocus={() => setFocus({ c, h })}
                onKeyDown={(e) => onKeyDown(e, c, h)}
                className={statusCell(
                  status,
                  "relative grid h-9 cursor-pointer touch-none place-items-center outline-none focus-visible:ring-[3px] focus-visible:ring-primary sm:h-8",
                )}
              >
                <StatusGlyph status={status} />
                {unsaved && (
                  <span aria-hidden="true" className="absolute top-1 right-1 size-1.5 rounded-full bg-primary" />
                )}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

/** The column template depends on the number of columns, so it is set inline. */
function gridStyle(count: number): React.CSSProperties {
  return { gridTemplateColumns: `2.75rem repeat(${count}, minmax(0, 1fr))` };
}

/** Busy / Asleep / Eraser picker: a native radio group styled as a segmented control. */
export function ToolPicker({ tool, onChange, name }: { tool: Tool; onChange: (tool: Tool) => void; name: string }) {
  const tools: Array<{ value: Tool; label: string }> = [
    { value: "busy", label: "Busy" },
    { value: "sleep", label: "Asleep" },
    { value: "free", label: "Eraser" },
  ];
  return (
    <fieldset className="flex rounded-control bg-secondary p-1">
      <legend className="sr-only">Paint with</legend>
      {tools.map((t) => (
        <label
          key={t.value}
          className="flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-[9px] px-2 text-sm font-semibold text-ink-muted transition-colors duration-150 has-checked:bg-surface has-checked:text-ink has-checked:shadow-rest has-focus-visible:ring-3 has-focus-visible:ring-ring/40"
        >
          <input
            type="radio"
            name={name}
            value={t.value}
            checked={tool === t.value}
            onChange={() => onChange(t.value)}
            className="sr-only"
          />
          <span className={statusCell(t.value, "grid size-5 place-items-center")} aria-hidden="true">
            <StatusGlyph status={t.value} />
          </span>
          {t.label}
        </label>
      ))}
    </fieldset>
  );
}
