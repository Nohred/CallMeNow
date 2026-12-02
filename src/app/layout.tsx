import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { ShoreStrip } from "@/components/illustrations";
import { ServiceWorker } from "./_components/service-worker";
import "./globals.css";

// Self-hosted by next/font at build time: no request to Google at runtime (CSP font-src 'self').
const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CallMeNow",
  description: "Find the hours you're both free, across Mexico and the Netherlands.",
  robots: { index: false, follow: false },
  applicationName: "CallMeNow",
  appleWebApp: { capable: true, title: "CallMeNow", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#e4f2f8",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${jakarta.variable} antialiased`}>
      <body className="min-h-dvh bg-background text-foreground">
        <ServiceWorker />
        <div className="flex min-h-dvh flex-col">
          {children}
          <footer className="mt-auto">
            <ShoreStrip />
            <p className="bg-sand px-5 pt-1 pb-[max(1.25rem,env(safe-area-inset-bottom))] text-center text-sm text-ink-muted">
              Private to the two of you.
            </p>
          </footer>
        </div>
      </body>
    </html>
  );
}
