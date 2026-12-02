import { cn } from "cn";
import { stroke, type IllustrationProps } from "./types";

/**
 * Original kawaii clownfish: an egg-shaped coral body with exactly two white
 * bands, rounded fins, a round fan tail and dot eyes. Faces right; flip with
 * `-scale-x-100`. Decorative only.
 */
export function Clownfish({ size = 48, className, swimming = false }: IllustrationProps & { swimming?: boolean }) {
  return (
    <svg
      viewBox="0 0 64 40"
      width={size}
      height={(size * 40) / 64}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      {/* fan tail */}
      <path
        className={swimming ? "anim-tail" : undefined}
        d="M16 20 C10 12 4 10.5 3.5 15 C3.2 17.6 5 20 5 20 C5 20 3.2 22.4 3.5 25 C4 29.5 10 28 16 20 Z"
        fill="var(--coral)"
        {...stroke}
      />
      {/* dorsal and belly fins, tucked behind the body */}
      <path d="M26 8.5 C28 1.5 39 1 41 7.5" fill="var(--coral)" {...stroke} />
      <path d="M28 31.5 C30 37.5 36.5 37 38 32.5" fill="var(--coral)" {...stroke} />
      {/* body */}
      <ellipse cx="34" cy="20" rx="20" ry="13.5" fill="var(--coral)" />
      {/* two white bands, outlined */}
      <path d="M41.6 7.4 Q38.6 20 41.6 32.6 L47 30.3 Q44.2 20 47 9.7 Z" fill="#fff" {...stroke} strokeWidth={1.5} />
      <path d="M25.6 7.4 Q22.6 20 25.6 32.6 L31 33.3 Q28.2 20 31 6.7 Z" fill="#fff" {...stroke} strokeWidth={1.5} />
      {/* soft highlight */}
      <ellipse cx="34" cy="11.5" rx="5" ry="2" fill="#fff" opacity="0.35" />
      {/* body outline on top hides the band seams */}
      <ellipse cx="34" cy="20" rx="20" ry="13.5" fill="none" {...stroke} />
      {/* pectoral fin */}
      <ellipse cx="37" cy="24.5" rx="4.2" ry="2.4" transform="rotate(28 37 24.5)" fill="var(--coral-deep)" {...stroke} strokeWidth={1.5} />
      {/* face */}
      <circle cx="49.5" cy="16.5" r="2.6" fill="var(--outline)" />
      <circle cx="50.4" cy="15.6" r="0.9" fill="#fff" />
      <ellipse cx="48.5" cy="22.3" rx="2.2" ry="1.3" fill="var(--blush)" opacity="0.8" />
      <path d="M51.8 22.2 q1.5 1.6 3 0" fill="none" {...stroke} strokeWidth={1.5} />
    </svg>
  );
}
