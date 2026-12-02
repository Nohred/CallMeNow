import type { Metadata, Viewport } from "next";
import { Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

// Self-hosted by next/font at build time: no request to Google at runtime (CSP font-src 'self').
const schibsted = Schibsted_Grotesk({
  variable: "--font-schibsted",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CallMeNow",
  description: "Find the hours you're both free, across Mexico City and Amsterdam.",
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f3f5f9",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${schibsted.variable} antialiased`}>
      <body className="min-h-dvh bg-background text-foreground">
        <div className="mx-auto flex min-h-dvh w-full max-w-[34rem] flex-col px-[max(1.25rem,env(safe-area-inset-left))] pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
          <header className="flex items-center gap-2.5 py-3">
            <Mark />
            <span className="text-[1.0625rem] font-semibold tracking-[-0.01em]">CallMeNow</span>
          </header>
          <main className="flex-1">{children}</main>
          <footer className="pt-10 text-sm text-ink-muted">Private to the two of you.</footer>
        </div>
      </body>
    </html>
  );
}

/** Two overlapping discs: Mexico and the Netherlands, with the shared part in between. */
function Mark() {
  return (
    <svg width="28" height="18" viewBox="0 0 28 18" aria-hidden="true" className="shrink-0">
      <circle cx="9" cy="9" r="8" fill="var(--marigold)" />
      <circle cx="19" cy="9" r="8" fill="var(--delft)" />
      <path d="M14 2.76a8 8 0 0 1 0 12.48 8 8 0 0 1 0-12.48Z" fill="var(--both)" />
    </svg>
  );
}
