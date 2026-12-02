import { cn } from "cn";
import type { HeatmapCell } from "./model";

/*
 * One visual language for grid cells and legend swatches. Every state has a
 * shape or glyph as well as a color, so nothing relies on color alone.
 */

export type SwatchKind = "both" | "best" | "partial" | "one" | "busy" | "asleep" | "booked" | "unmarked" | "skipped";

export function kindOf(cell: HeatmapCell): SwatchKind {
  if (cell.state === "both") return cell.best ? "best" : cell.partial ? "partial" : "both";
  return cell.state;
}

const SURFACE: Record<SwatchKind, string> = {
  best: "bg-both-700 text-white",
  both: "bg-both-500 text-ink ring-1 ring-inset ring-both-700/45",
  partial: "bg-both-100 text-both-700 ring-1 ring-inset ring-both-500",
  one: "bg-surface text-ink-muted border-[1.5px] border-dashed border-one-free-ring",
  busy: "bg-busy bg-hatch",
  asleep: "bg-asleep text-ink-muted",
  booked: "bg-booked text-white",
  unmarked: "bg-busy/60",
  skipped: "border border-dotted border-one-free-ring/70 bg-transparent",
};

export function cellSurface(kind: SwatchKind, className?: string) {
  return cn("grid place-items-center rounded-cell transition-colors duration-150", SURFACE[kind], className);
}

export function CellGlyph({ kind, size = 12 }: { kind: SwatchKind; size?: number }) {
  const common = { width: size, height: size, viewBox: "0 0 12 12", "aria-hidden": true, focusable: false } as const;
  switch (kind) {
    case "best":
      return (
        <svg {...common}>
          <path d="M6 1.2l1.4 2.9 3.2.4-2.3 2.2.6 3.1L6 8.3 3.1 9.8l.6-3.1L1.4 4.5l3.2-.4z" fill="currentColor" />
        </svg>
      );
    case "both":
    case "partial":
      return (
        <svg {...common}>
          <path d="M2.6 6.3l2.2 2.1 4.6-4.8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      );
    case "one":
      return (
        <svg {...common}>
          <circle cx="6" cy="6" r="1.5" fill="currentColor" />
        </svg>
      );
    case "asleep":
      return (
        <svg {...common}>
          <path d="M8.6 7.9A3.6 3.6 0 0 1 4.1 3.4 3.6 3.6 0 1 0 8.6 7.9z" fill="currentColor" opacity="0.75" />
        </svg>
      );
    case "booked":
      return (
        <svg {...common}>
          <path
            d="M3.3 1.8l1.3 1.9-.8 1.2c.5 1.1 1.3 1.9 2.4 2.4l1.2-.8 1.9 1.3-.6 1.6c-3.4-.1-6.4-3.1-6.5-6.5z"
            fill="currentColor"
          />
        </svg>
      );
    default:
      return null;
  }
}
