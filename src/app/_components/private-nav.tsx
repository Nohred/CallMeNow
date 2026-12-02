import Link from "next/link";

/** Top links for signed-in pages, as pills on the wave. Static, so it is part of the prerendered shell. */
export function PrivateNav({ current }: { current: "home" | "settings" | "welcome" }) {
  const links = [
    { key: "home", href: "/home", label: "Home" },
    { key: "settings", href: "/settings", label: "Settings" },
  ] as const;
  return (
    <nav aria-label="Main" className="flex gap-1 rounded-pill bg-surface/70 p-1 text-[0.9375rem] shadow-rest">
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={current === link.key ? "page" : undefined}
          className="inline-flex min-h-10 items-center rounded-pill px-3.5 font-medium text-wave-text transition-colors duration-150 outline-none hover:text-ink focus-visible:ring-3 focus-visible:ring-ring/40 aria-[current=page]:bg-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary-foreground"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
