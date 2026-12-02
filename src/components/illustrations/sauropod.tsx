import { cn } from "cn";
import { stroke, type IllustrationProps } from "./types";

/**
 * Original round sauropod (long-neck dinosaur) in soft green. `rest` lies on
 * the sand with sleepy eyes; `wave` stands with one front foot lifted.
 * Faces right. Decorative only.
 */
export function Sauropod({ size = 72, className, pose = "wave" }: IllustrationProps & { pose?: "rest" | "wave" }) {
  const resting = pose === "rest";
  return (
    <svg
      viewBox="0 0 96 64"
      width={size}
      height={(size * 64) / 96}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 overflow-visible", className)}
    >
      {/* tail */}
      <path d="M24 44 C14 45 7 41 3 34 C9 37.5 16 38.5 25 36.5 Z" fill="var(--dino-green)" {...stroke} />
      {/* legs */}
      {resting ? (
        <>
          <rect x="29" y="47" width="10" height="7" rx="3.5" fill="var(--dino-green)" {...stroke} />
          <rect x="55" y="47" width="10" height="7" rx="3.5" fill="var(--dino-green)" {...stroke} />
        </>
      ) : (
        <>
          <rect x="28" y="44" width="9" height="15" rx="4.5" fill="var(--dino-green)" {...stroke} />
          <rect x="39" y="45" width="9" height="14" rx="4.5" fill="#6bb894" {...stroke} />
          <rect x="52" y="45" width="9" height="14" rx="4.5" fill="#6bb894" {...stroke} />
          <rect
            x="61"
            y="40"
            width="9"
            height="14"
            rx="4.5"
            transform="rotate(-38 65.5 44)"
            fill="var(--dino-green)"
            {...stroke}
          />
          <circle cx="30.8" cy="56.5" r="0.9" fill="#fff" />
          <circle cx="34.2" cy="56.5" r="0.9" fill="#fff" />
        </>
      )}
      {/* neck */}
      <path
        d={resting ? "M56 34 C64 32 70 26 73 22 L81 27 C76 33 70 40 62 44 Z" : "M57 33 C63 30 65 18 69 12 L79 15 C75 21 72 32 66 41 Z"}
        fill="var(--dino-green)"
        {...stroke}
      />
      {/* body */}
      <ellipse cx="46" cy={resting ? 42 : 40} rx="24" ry="14" fill="var(--dino-green)" {...stroke} />
      <ellipse cx="47" cy={resting ? 48 : 46} rx="15" ry="5" fill="#a8dcc3" />
      <ellipse cx="40" cy={resting ? 34 : 32} rx="8" ry="2.8" fill="#fff" opacity="0.3" />
      <circle cx="50" cy={resting ? 32 : 30} r="2.2" fill="#5fb28c" />
      <circle cx="57" cy={resting ? 35 : 33} r="1.7" fill="#5fb28c" />
      <circle cx="33" cy={resting ? 36 : 34} r="1.8" fill="#5fb28c" />
      {/* head */}
      <g transform={resting ? "translate(2 12)" : undefined}>
        <ellipse cx="79" cy="12" rx="10" ry="8" fill="var(--dino-green)" {...stroke} />
        {resting ? (
          <path d="M79.5 10.5 q2 1.8 4 0" fill="none" {...stroke} strokeWidth={1.6} />
        ) : (
          <>
            <circle cx="81.5" cy="10" r="2" fill="var(--outline)" />
            <circle cx="82.2" cy="9.3" r="0.7" fill="#fff" />
          </>
        )}
        <ellipse cx="84.5" cy="14.5" rx="2" ry="1.2" fill="var(--blush)" opacity="0.85" />
        <path d="M85.5 16 q1.6 1.2 3 -0.2" fill="none" {...stroke} strokeWidth={1.5} />
      </g>
    </svg>
  );
}
