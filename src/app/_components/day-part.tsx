import { cn } from "cn";

/*
 * Morning / afternoon / evening / night for a local hour, with a small sun or
 * moon. Decorative art is aria-hidden; the words carry the meaning.
 */

export type DayPart = "morning" | "afternoon" | "evening" | "night";

export function dayPart(hour: number): DayPart {
  if (hour >= 5 && hour < 12) return "morning";
  if (hour >= 12 && hour < 18) return "afternoon";
  if (hour >= 18 && hour < 22) return "evening";
  return "night";
}

export const GREETING: Record<DayPart, string> = {
  morning: "Good morning",
  afternoon: "Good afternoon",
  evening: "Good evening",
  night: "Hello, night owl",
};

export function DayPartIcon({ part, className }: { part: DayPart; className?: string }) {
  const sun = part === "morning" || part === "afternoon";
  return (
    <svg viewBox="0 0 16 16" width={14} height={14} aria-hidden="true" className={cn("shrink-0", sun ? "text-coral" : "text-asleep", className)}>
      {sun ? (
        <>
          <circle cx="8" cy="8" r="3.2" fill="currentColor" />
          <g stroke="currentColor" strokeWidth="1.4" strokeLinecap="round">
            <path d="M8 1.5v1.6M8 12.9v1.6M1.5 8h1.6M12.9 8h1.6M3.4 3.4l1.1 1.1M11.5 11.5l1.1 1.1M3.4 12.6l1.1-1.1M11.5 4.5l1.1-1.1" />
          </g>
        </>
      ) : (
        <path d="M10.8 2.2a6 6 0 1 0 3 9.9 5 5 0 0 1-3-9.9z" fill="currentColor" />
      )}
    </svg>
  );
}
