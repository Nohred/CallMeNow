import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Panel } from "@/app/_components/form";
import { InvitePanel, JoinCouple } from "@/app/_components/pairing";
import { PrivateNav } from "@/app/_components/private-nav";
import { ProfileForm } from "@/app/_components/profile-form";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { listTimeZones } from "@/lib/time-zones";

export const metadata: Metadata = { title: "Welcome · CallMeNow" };

export default function WelcomePage() {
  return (
    <PageShell homeHref="/home" nav={<PrivateNav current="welcome" />}>
      <PageTitle title="Set up CallMeNow" lead="Two quick steps: tell us your time zone, then pair up with your partner." />
      <div className="space-y-4">
        <Suspense fallback={<PanelSkeleton count={2} />}>
          <Welcome />
        </Suspense>
      </div>
    </PageShell>
  );
}

async function Welcome() {
  const account = await loadAccount();
  if (account.pairing === "paired") redirect("/home");
  const { me } = account;

  return (
    <>
      <Panel title="1. About you" description="Your partner sees your name. All times show on your own clock.">
        <ProfileForm
          displayName={me.displayName}
          timeZone={me.timeZone}
          timeZones={listTimeZones()}
          suggestDeviceZone={me.timeZone === "UTC"}
          submitLabel="Continue"
        />
      </Panel>

      <Panel
        title={account.pairing === "solo" ? "2. Invite your partner" : "2. Waiting for your partner"}
        description={
          account.pairing === "solo"
            ? "Get a one-time code and send it to them. It works for 24 hours."
            : "Once they sign in and enter your code, this page takes you to your shared home."
        }
      >
        <InvitePanel pairing={account.pairing} timeZone={me.timeZone} activeUntil={account.pendingInviteExpiresAt} />
      </Panel>

      {account.pairing === "solo" && (
        <Panel title="Or join your partner" description="Did your partner already send you a code? Enter it here.">
          <JoinCouple />
        </Panel>
      )}
    </>
  );
}
