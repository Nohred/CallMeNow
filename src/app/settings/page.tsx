import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Panel } from "@/app/_components/form";
import { buttonClass } from "@/app/_components/styles";
import { InvitePanel } from "@/app/_components/pairing";
import { PrivateNav } from "@/app/_components/private-nav";
import { ProfileForm } from "@/app/_components/profile-form";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { listTimeZones } from "@/lib/time-zones";
import { DeleteAccount, SignOutButton } from "./danger-zone";

export const metadata: Metadata = { title: "Settings · CallMeNow" };

export default function SettingsPage() {
  return (
    <>
      <PrivateNav current="settings" />
      <section className="pt-5">
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-[-0.02em]">Settings</h1>
        <div className="mt-6 space-y-4">
          <Suspense fallback={<PanelSkeleton count={3} />}>
            <Settings />
          </Suspense>
          <Panel title="Account" description="CallMeNow keeps only your name, email, time zone and schedule.">
            <div className="space-y-3">
              <SignOutButton />
              <DeleteAccount />
            </div>
          </Panel>
        </div>
      </section>
    </>
  );
}

async function Settings() {
  const { me, partner, pairing, pendingInviteExpiresAt } = await loadAccount();
  return (
    <>
      <Panel title="Profile">
        <ProfileForm displayName={me.displayName} timeZone={me.timeZone} timeZones={listTimeZones()} />
      </Panel>
      <Panel title="Your partner">
        {pairing === "paired" && partner ? (
          <p className="text-[0.9375rem]" data-testid="partner">
            <strong className="font-semibold">{partner.displayName}</strong>
            <span className="text-ink-muted"> · {partner.timeZone.replace(/_/g, " ")}</span>
          </p>
        ) : pairing === "waiting_for_partner" ? (
          <InvitePanel pairing={pairing} timeZone={me.timeZone} activeUntil={pendingInviteExpiresAt} />
        ) : (
          <div className="space-y-3">
            <p className="text-[0.9375rem] text-ink-muted">You haven’t paired up yet.</p>
            <Link href="/welcome" className={buttonClass("primary", "w-full")}>
              Pair up
            </Link>
          </div>
        )}
      </Panel>
    </>
  );
}
