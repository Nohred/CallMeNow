import { cn } from "cn";

/* Shared class names for the account screens (usable from Server and Client Components). */

export const inputClass =
  "h-11 w-full rounded-lg border border-input bg-card px-3 text-base text-foreground shadow-[inset_0_1px_0_rgb(22_32_58/0.04)] outline-none transition-[border-color,box-shadow] placeholder:text-ink-muted/70 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/25 aria-invalid:border-destructive aria-invalid:ring-destructive/15";

export type ButtonTone = "primary" | "secondary" | "danger" | "quiet";

const tones: Record<ButtonTone, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary/90",
  secondary: "bg-card text-foreground ring-1 ring-inset ring-border hover:bg-muted",
  danger: "bg-destructive text-white hover:bg-destructive/90",
  quiet: "text-primary hover:bg-muted",
};

export function buttonClass(tone: ButtonTone = "primary", className?: string) {
  return cn(
    "inline-flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-[0.9375rem] font-semibold transition-colors outline-none select-none focus-visible:ring-3 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-55",
    tones[tone],
    className,
  );
}

