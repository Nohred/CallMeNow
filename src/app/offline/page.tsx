import type { Metadata } from "next";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { EmptyScene } from "@/components/illustrations";

export const metadata: Metadata = { title: "Offline · CallMeNow" };

/** Shown by the service worker when a page can't load without a connection. */
export default function OfflinePage() {
  return (
    <PageShell>
      <PageTitle title="You’re offline" lead="CallMeNow needs a connection to show your latest schedule. Try again once you’re back online." />
      <div className="flex justify-center">
        <EmptyScene />
      </div>
    </PageShell>
  );
}
