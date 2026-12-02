import { cn } from "cn";

/* Shared class names for the account screens (usable from Server and Client Components). */

export const inputClass =
  "h-12 w-full rounded-control border border-input bg-surface px-3.5 text-base text-foreground shadow-[inset_0_1px_0_rgb(15_37_64/0.04)] outline-none transition-[border-color,box-shadow] duration-150 placeholder:text-ink-muted/80 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/20 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

export type ButtonTone = "primary" | "secondary" | "danger" | "quiet";

const tones: Record<ButtonTone, string> = {
  primary: "bg-primary text-primary-foreground shadow-rest hover:bg-primary/92 active:translate-y-px",
  secondary: "bg-surface text-foreground ring-1 ring-inset ring-input hover:bg-secondary active:translate-y-px",
  danger: "bg-destructive text-white hover:bg-destructive/92 active:translate-y-px",
  quiet: "text-primary hover:bg-secondary",
};

export function buttonClass(tone: ButtonTone = "primary", className?: string) {
  return cn(
    "inline-flex h-12 items-center justify-center gap-2 rounded-control px-5 text-[0.9375rem] font-semibold transition-[background-color,transform,box-shadow] duration-150 outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-55",
    tones[tone],
    className,
  );
}

/** Raised white surface used by panels and the heatmap card. */
export const surfaceClass = "rounded-surface bg-surface ring-1 ring-outline/[0.06]";
