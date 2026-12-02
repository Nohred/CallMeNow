import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Clocks } from "@/app/_components/clocks";
import { Panel } from "@/app/_components/form";
import { PrivateNav } from "@/app/_components/private-nav";
import { PanelSkeleton } from "@/app/_components/skeleton";

export const metadata: Metadata = { title: "Home · CallMeNow" };

export default function HomePage() {
  return (
    <>
      <PrivateNav current="home" />
      <Suspense fallback={<PanelSkeleton count={2} />}>
        <Home />
      </Suspense>
    </>
  );
}

async function Home() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  const { me, partner } = account;

  return (
    <section className="pt-5">
      <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em] text-balance">
        You and {partner.displayName}
      </h1>
      <div className="mt-5">
        <Clocks me={me} partner={partner} />
      </div>
      <Panel
        className="mt-6"
        title="Next: your typical week"
        description="Soon you’ll paint the hours you’re busy, asleep or free, and CallMeNow will show when you’re both free over the next 14 days."
      >
        <p className="text-sm text-ink-muted">Coming in the next update.</p>
      </Panel>
    </section>
  );
}
