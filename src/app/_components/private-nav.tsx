import { cn } from "cn";
import Link from "next/link";
import { Suspense } from "react";
import { RequestsBadge } from "./requests-badge";

export type NavKey = "home" | "week" | "calls" | "settings" | "welcome";

/**
 * Top links for signed-in pages, as pills on the wave. On phones they take a
 * full row of their own under the logo (four equal, thumb-sized targets).
 * Static, so it is part of the prerendered shell; only the requests badge on
 * Home streams in.
 */
export function PrivateNav({ current }: { current: NavKey }) {
  const links = [
    { key: "home", href: "/home", label: "Home" },
    { key: "week", href: "/week", label: "My week" },
    { key: "calls", href: "/calls", label: "Calls" },
    { key: "settings", href: "/settings", label: "Settings" },
  ] as const;
  return (
    <nav
      aria-label="Main"
      className="order-last grid w-full grid-cols-4 gap-1 rounded-pill bg-surface/70 p-1 text-[0.875rem] shadow-rest sm:order-none sm:flex sm:w-auto sm:text-[0.9375rem]"
    >
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={current === link.key ? "page" : undefined}
          className={cn(
            "inline-flex min-h-11 items-center justify-center rounded-pill px-2 font-medium whitespace-nowrap text-wave-text transition-colors duration-150 outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40 sm:min-h-10 sm:px-3.5",
            "aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground",
          )}
        >
          {link.label}
          {link.key === "home" && (
            <Suspense fallback={null}>
              <RequestsBadge />
            </Suspense>
          )}
        </Link>
      ))}
    </nav>
  );
}
