import { cn } from "cn";
import { stroke, type IllustrationProps } from "./types";

/** Three outlined bubbles that rise and fade (only with motion allowed). */
export function Bubbles({ size = 18, className }: IllustrationProps) {
  const bubbles = [
    { cx: 4, cy: 30, r: 2.5, d: "6.5s", delay: "0s" },
    { cx: 11, cy: 34, r: 3.5, d: "8s", delay: "1.6s" },
    { cx: 15, cy: 26, r: 1.8, d: "7s", delay: "3.1s" },
  ];
  return (
    <svg
      viewBox="0 0 20 40"
      width={size}
      height={size * 2}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      {bubbles.map((b) => (
        <circle
          key={b.cx}
          className="anim-bubble"
          style={{ "--bubble-duration": b.d, "--bubble-delay": b.delay } as React.CSSProperties}
          cx={b.cx}
          cy={b.cy}
          r={b.r}
          fill="#fff"
          fillOpacity="0.6"
          stroke="var(--outline)"
          strokeOpacity="0.45"
          strokeWidth="1.2"
        />
      ))}
    </svg>
  );
}

/** Two or three rounded kelp blades that sway from the base. */
export function Seaweed({ size = 26, className, blades = 3 }: IllustrationProps & { blades?: 2 | 3 }) {
  const all = [
    { d: "M8 48 C2 38 12 30 6 20 C2 13 8 7 7 2 C13 8 11 15 14 22 C18 31 10 38 14 48 Z", fill: "var(--kelp)", delay: "0s" },
    { d: "M16 48 C14 40 22 34 19 25 C17 19 21 14 22 10 C26 17 24 24 25 30 C26 38 21 42 22 48 Z", fill: "#77c3a3", delay: "-2s" },
    { d: "M2 48 C0 43 4 39 2 34 C5 37 7 41 6 48 Z", fill: "#a6dbc4", delay: "-1s" },
  ].slice(0, blades);
  return (
    <svg
      viewBox="0 0 28 48"
      width={size}
      height={(size * 48) / 28}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      {all.map((b) => (
        <path
          key={b.d}
          className="anim-sway"
          style={{ "--sway-delay": b.delay } as React.CSSProperties}
          d={b.d}
          fill={b.fill}
          {...stroke}
          strokeWidth={1.6}
        />
      ))}
    </svg>
  );
}

/** A smooth sand-colored rock for mascots to hide behind. */
export function Rock({ size = 80, className }: IllustrationProps) {
  return (
    <svg
      viewBox="0 0 80 36"
      width={size}
      height={(size * 36) / 80}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      <path d="M4 34 C2 20 14 6 34 5 C52 4 70 12 76 34 Z" fill="var(--sand-deep)" {...stroke} />
      <ellipse cx="28" cy="13" rx="9" ry="2.6" fill="#fff" opacity="0.45" />
      <circle cx="56" cy="22" r="1.6" fill="var(--outline)" opacity="0.18" />
      <circle cx="20" cy="26" r="1.2" fill="var(--outline)" opacity="0.18" />
    </svg>
  );
}

/** Tiny heart bubble shown between the two mascots. */
export function HeartBubble({ size = 16, className }: IllustrationProps) {
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} aria-hidden="true" focusable="false" className={cn("shrink-0", className)}>
      <circle cx="10" cy="10" r="9" fill="#fff" fillOpacity="0.8" stroke="var(--outline)" strokeOpacity="0.4" strokeWidth="1.2" />
      <path d="M10 14.2 C6 11.4 5.4 9.4 6.4 7.8 C7.4 6.4 9.2 6.6 10 8 C10.8 6.6 12.6 6.4 13.6 7.8 C14.6 9.4 14 11.4 10 14.2 Z" fill="var(--blush)" />
    </svg>
  );
}
