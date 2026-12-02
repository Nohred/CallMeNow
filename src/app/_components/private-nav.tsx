import Link from "next/link";

/** Top links for signed-in pages. Static, so it is part of the prerendered shell. */
export function PrivateNav({ current }: { current: "home" | "settings" | "welcome" }) {
  const links = [
    { key: "home", href: "/home", label: "Home" },
    { key: "settings", href: "/settings", label: "Settings" },
  ] as const;
  return (
    <nav aria-label="Main" className="-mx-2 flex gap-1 text-[0.9375rem]">
      {links.map((link) => (
        <Link
          key={link.key}
          href={link.href}
          aria-current={current === link.key ? "page" : undefined}
          className="rounded-md px-2 py-2.5 text-ink-muted transition-colors hover:text-foreground aria-[current=page]:font-semibold aria-[current=page]:text-foreground"
        >
          {link.label}
        </Link>
      ))}
    </nav>
  );
}
