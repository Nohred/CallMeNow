import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Clocks, ClocksSkeleton } from "@/app/_components/clocks";
import { HeatmapEmptyState } from "@/app/_components/heatmap/empty-state";
import { PrivateNav } from "@/app/_components/private-nav";
import { PageShell } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";

export const metadata: Metadata = { title: "Home · CallMeNow" };

export default function HomePage() {
  return (
    <PageShell
      width="wide"
      homeHref="/home"
      nav={<PrivateNav current="home" />}
      hero={
        <Suspense fallback={<ClocksSkeleton />}>
          <HomeHero />
        </Suspense>
      }
    >
      <Suspense fallback={<PanelSkeleton />}>
        <Home />
      </Suspense>
    </PageShell>
  );
}

async function HomeHero() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  const { me, partner } = account;
  return (
    <>
      <h1 className="mb-4 text-[1.625rem] leading-[1.15] font-bold tracking-[-0.02em] text-balance sm:text-[1.875rem]">
        You and {partner.displayName}
      </h1>
      <Clocks me={me} partner={partner} />
    </>
  );
}

async function Home() {
  const account = await loadAccount();
  if (account.pairing !== "paired" || !account.partner) redirect("/welcome");
  // Weekly availability arrives in phase 3; until then the heatmap shows its empty state.
  return (
    <div className="pt-4">
      <HeatmapEmptyState partnerName={account.partner.displayName} />
    </div>
  );
}
