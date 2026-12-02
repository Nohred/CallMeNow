import { cn } from "cn";
import { stroke, type IllustrationProps } from "./types";

/**
 * Original baby T-rex in lilac: oversized round head, tiny arms, stubby legs
 * and a toothless "rawr". Faces right. Decorative only.
 */
export function BabyRex({ size = 44, className, pose = "walk" }: IllustrationProps & { pose?: "walk" | "wave" }) {
  return (
    <svg
      viewBox="0 0 56 64"
      width={size}
      height={(size * 64) / 56}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      {/* back bumps */}
      <circle cx="21" cy="13" r="3" fill="#9d88ee" {...stroke} strokeWidth={1.6} />
      <circle cx="17.5" cy="21" r="2.7" fill="#9d88ee" {...stroke} strokeWidth={1.6} />
      <circle cx="15" cy="29" r="2.3" fill="#9d88ee" {...stroke} strokeWidth={1.6} />
      {/* tail */}
      <path d="M17 44 C10 46 4.5 44 2 38.5 C7.5 40.5 12 40 17.5 37.5 Z" fill="var(--dino-lilac)" {...stroke} />
      {/* legs */}
      <rect x="18.5" y="49" width="8" height="11" rx="4" fill="var(--dino-lilac)" {...stroke} />
      <rect x="29" y="49" width="8" height="11" rx="4" fill="#a893f2" {...stroke} />
      {/* body */}
      <ellipse cx="26" cy="42" rx="13" ry="13" fill="var(--dino-lilac)" {...stroke} />
      <ellipse cx="29" cy="46" rx="7" ry="7" fill="#dcd2fb" />
      {/* arms */}
      <ellipse cx="37" cy="38.5" rx="3.4" ry="2" transform="rotate(-25 37 38.5)" fill="var(--dino-lilac)" {...stroke} strokeWidth={1.6} />
      {pose === "wave" ? (
        <ellipse cx="38.5" cy="30" rx="3.4" ry="2" transform="rotate(-70 38.5 30)" fill="var(--dino-lilac)" {...stroke} strokeWidth={1.6} />
      ) : (
        <ellipse cx="35" cy="42.5" rx="3.2" ry="1.9" transform="rotate(-15 35 42.5)" fill="var(--dino-lilac)" {...stroke} strokeWidth={1.6} />
      )}
      {/* head */}
      <ellipse cx="34" cy="20" rx="15" ry="13" fill="var(--dino-lilac)" {...stroke} />
      <ellipse cx="29" cy="13" rx="6" ry="2.4" fill="#fff" opacity="0.35" />
      <circle cx="39" cy="17" r="2.2" fill="var(--outline)" />
      <circle cx="39.8" cy="16.2" r="0.8" fill="#fff" />
      <ellipse cx="42.5" cy="23.5" rx="2.2" ry="1.3" fill="var(--blush)" opacity="0.85" />
      <path d="M43.5 26 q3 4.2 5.6 -0.4 Z" fill="var(--outline)" {...stroke} strokeWidth={1.4} />
      <circle cx="46.6" cy="18.5" r="0.7" fill="var(--outline)" />
    </svg>
  );
}
