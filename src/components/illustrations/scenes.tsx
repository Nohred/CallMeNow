import { cn } from "cn";
import { BabyRex } from "./baby-rex";
import { Bubbles, HeartBubble, Rock, Seaweed } from "./bits";
import { Clownfish } from "./clownfish";
import { Sauropod } from "./sauropod";
import { stroke } from "./types";

/*
 * Composed scenes. All of them are aria-hidden and pointer-events-none, and
 * live outside data: the wave above the page, the shore below it, and the
 * small vignettes in banners and empty states.
 */

/** Soft layered wave edge at the bottom of the header. */
export function WaveEdge({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 1440 48"
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
      className={cn("pointer-events-none block h-7 w-full sm:h-10", className)}
    >
      <path d="M0 18 C180 40 360 4 540 18 C720 32 900 6 1080 16 C1260 26 1350 12 1440 14 V0 H0 Z" fill="var(--wave-3)" />
      <path d="M0 8 C200 28 380 0 560 10 C740 20 920 2 1100 8 C1260 14 1360 4 1440 6 V0 H0 Z" fill="var(--wave-2)" />
    </svg>
  );
}

/** The fish lane inside the header: a few clownfish drifting across with bubbles. */
export function SwimmingFish({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none relative h-9 overflow-hidden", className)}>
      <div className="anim-swim absolute inset-y-0 left-0 w-full" style={{ "--swim-duration": "34s" } as React.CSSProperties}>
        <div className="absolute top-1.5 left-[12%] flex items-end gap-0.5">
          <Clownfish size={30} swimming />
          <Bubbles size={9} className="-translate-y-2" />
        </div>
      </div>
      <div
        className="anim-swim-back absolute inset-y-0 left-0 w-full"
        style={{ "--swim-duration": "41s", "--swim-delay": "-18s" } as React.CSSProperties}
      >
        <div className="absolute top-4 left-[62%]">
          <Clownfish size={20} swimming className="-scale-x-100" />
        </div>
      </div>
      <div
        className="anim-swim absolute inset-y-0 left-0 hidden w-full sm:block"
        style={{ "--swim-duration": "52s", "--swim-delay": "-30s" } as React.CSSProperties}
      >
        <div className="absolute top-0 left-[84%]">
          <Clownfish size={22} swimming />
        </div>
      </div>
    </div>
  );
}

/** Sandy shore at the bottom of every page: seaweed, a resting sauropod and a strolling baby T-rex. */
export function ShoreStrip({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none relative h-16 sm:h-20", className)}>
      <svg viewBox="0 0 1440 80" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 h-full w-full" focusable="false">
        <path d="M0 22 C220 6 420 30 720 18 C1000 8 1220 26 1440 14 V80 H0 Z" fill="var(--sand)" />
        <path d="M0 22 C220 6 420 30 720 18 C1000 8 1220 26 1440 14" fill="none" stroke="var(--sand-deep)" strokeWidth="3" />
      </svg>
      <div className="absolute inset-x-0 bottom-1 mx-auto flex max-w-[72rem] items-end justify-between px-4 sm:px-8">
        <div className="flex items-end gap-1">
          <Seaweed size={18} blades={3} className="sm:w-[24px]" />
          <Sauropod pose="rest" size={64} className="anim-breathe sm:w-[84px]" />
        </div>
        <div className="flex items-end gap-2">
          <div className="anim-stroll">
            <div className="anim-step">
              <BabyRex size={30} className="sm:w-[38px]" />
            </div>
          </div>
          <Seaweed size={16} blades={2} className="sm:w-[22px]" />
        </div>
      </div>
    </div>
  );
}

/** Dinosaur and clownfish waving at each other at the water's edge ("You're both free"). */
export function TogetherScene({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("pointer-events-none relative h-[72px] w-[148px] shrink-0", className)}>
      <svg viewBox="0 0 148 72" aria-hidden="true" className="absolute inset-0" focusable="false">
        {/* water on the right, sand bank on the left */}
        <path d="M70 72 C76 54 96 50 148 52 V72 Z" fill="var(--wave-2)" />
        <path d="M78 60 q8 -5 16 0 q8 5 16 0 q8 -5 16 0 q8 5 22 0" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
        <path d="M0 72 V58 C24 52 56 54 84 72 Z" fill="var(--sand)" {...stroke} strokeWidth={1.6} />
        {/* splash */}
        <path d="M112 52 l-3 -6 M118 50 l0 -7 M124 52 l3 -6" {...stroke} strokeWidth={1.6} fill="none" opacity="0.6" />
      </svg>
      <Sauropod pose="wave" size={74} className="absolute bottom-[10px] left-0" />
      <HeartBubble size={16} className="anim-pulse-soft absolute top-1 left-[74px]" />
      <Clownfish size={38} className="anim-bob absolute top-[14px] right-[6px] -scale-x-100 -rotate-[18deg]" />
    </div>
  );
}

/** Dinosaur peeking over a rock while the clownfish blows a bubble (empty and loading states). */
export function EmptyScene({ className, size = "md" }: { className?: string; size?: "sm" | "md" }) {
  const small = size === "sm";
  return (
    <div
      aria-hidden="true"
      className={cn("pointer-events-none relative shrink-0", small ? "h-[64px] w-[120px]" : "h-[96px] w-[180px]", className)}
    >
      <div className={cn("absolute", small ? "bottom-[14px] left-[6px]" : "bottom-[22px] left-[10px]")}>
        <Sauropod pose="wave" size={small ? 56 : 84} />
      </div>
      <Rock size={small ? 76 : 112} className="absolute bottom-0 left-0" />
      <div className={cn("absolute flex items-end", small ? "right-0 bottom-3" : "right-0 bottom-6")}>
        <Bubbles size={small ? 10 : 14} className="mb-3" />
        <div className="anim-bob">
          <Clownfish size={small ? 34 : 48} className="-scale-x-100" />
        </div>
      </div>
    </div>
  );
}

/** The app mark: a wave with a little fish, on the primary blue. */
export function BrandMark({ size = 34, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 34 34" width={size} height={size} aria-hidden="true" focusable="false" className={cn("shrink-0", className)}>
      <rect width="34" height="34" rx="10" fill="var(--primary)" />
      <path d="M6 21 q3.5 -3 7 0 t7 0 t8 0" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M6 26.5 q3.5 -3 7 0 t7 0 t8 0" fill="none" stroke="#fff" strokeOpacity="0.55" strokeWidth="2.2" strokeLinecap="round" />
      <ellipse cx="18" cy="11.5" rx="5" ry="3.4" fill="var(--coral)" />
      <path d="M13.5 11.5 l-3.2 -2.6 v5.2 Z" fill="var(--coral)" />
      <path d="M17.4 8.4 v6.2" stroke="#fff" strokeWidth="1.5" />
      <circle cx="20.6" cy="10.8" r="0.9" fill="var(--outline)" />
    </svg>
  );
}
