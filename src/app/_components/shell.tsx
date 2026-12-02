import { cn } from "cn";
import Link from "next/link";
import { BrandMark, SwimmingFish, WaveEdge } from "@/components/illustrations";

/*
 * Page frame: the wave header (logo, nav, an optional hero such as the two
 * clocks, and a lane of swimming fish) above the page content. The shore at
 * the bottom lives in the root layout. Decorations never overlap content:
 * the fish have their own lane under the hero.
 */

const WIDTHS = {
  narrow: "max-w-[34rem]",
  wide: "max-w-[72rem]",
} as const;

export type PageWidth = keyof typeof WIDTHS;

export function PageShell({
  width = "narrow",
  nav,
  hero,
  homeHref = "/",
  children,
}: {
  width?: PageWidth;
  /** Where the logo leads: "/" for signed-out pages, "/home" for private ones (avoids a redirect). */
  homeHref?: "/" | "/home";
  nav?: React.ReactNode;
  hero?: React.ReactNode;
  children: React.ReactNode;
}) {
  const inner = cn("mx-auto w-full px-[max(1.25rem,env(safe-area-inset-left))] sm:px-8", WIDTHS[width]);
  return (
    <>
      <header className="relative overflow-hidden bg-linear-to-b from-wave-1 to-wave-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className={inner}>
          <div className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <Link href={homeHref} prefetch={false} className="-ml-1 flex items-center gap-2.5 rounded-control p-1 outline-none focus-visible:ring-3 focus-visible:ring-ring/40">
              <BrandMark size={32} />
              <span className="text-[1.0625rem] font-extrabold tracking-[-0.015em]">CallMeNow</span>
            </Link>
            {nav}
          </div>
          {hero && <div className="pt-4">{hero}</div>}
        </div>
        <SwimmingFish className="mt-2" />
        <WaveEdge className="bg-background" />
      </header>
      <main className={cn(inner, "flex-1 pt-2 pb-10")}>{children}</main>
    </>
  );
}

/** Page heading with an optional lead paragraph. */
export function PageTitle({ title, lead }: { title: React.ReactNode; lead?: React.ReactNode }) {
  return (
    <div className="pt-4 pb-6">
      <h1 className="text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] text-balance sm:text-[1.875rem]">{title}</h1>
      {lead && <p className="mt-2 max-w-[65ch] text-ink-muted">{lead}</p>}
    </div>
  );
}
