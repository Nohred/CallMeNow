import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { loadAccount } from "@/app/_data/account";
import { Panel } from "@/app/_components/form";
import { buttonClass } from "@/app/_components/styles";
import { InvitePanel } from "@/app/_components/pairing";
import { PrivateNav } from "@/app/_components/private-nav";
import { ProfileForm } from "@/app/_components/profile-form";
import { PageShell, PageTitle } from "@/app/_components/shell";
import { PanelSkeleton } from "@/app/_components/skeleton";
import { CoupleNameForm } from "./couple-name-form";
import { MascotBadge } from "@/components/illustrations";
import { mascotsFor } from "@/lib/mascot";
import { placeFor } from "@/lib/place";
import { listTimeZones } from "@/lib/time-zones";
import { getCalendarFeed } from "@/domain/calls/calendar";
import { runDomainFunction } from "@/domain/run";
import { getDomainContext } from "@/lib/auth";
import { CalendarFeed } from "./calendar-feed";
import { DeleteAccount, SignOutButton } from "./danger-zone";

export const metadata: Metadata = { title: "Settings · CallMeNow" };

export default function SettingsPage() {
  return (
    <PageShell homeHref="/home" nav={<PrivateNav current="settings" />}>
      <PageTitle title="Settings" />
      <div className="space-y-4">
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
    </PageShell>
  );
}

async function Settings() {
  const { me, partner, pairing, pendingInviteExpiresAt, coupleName } = await loadAccount();
  return (
    <>
      <Panel title="Profile">
        <ProfileForm displayName={me.displayName} timeZone={me.timeZone} timeZones={listTimeZones()} />
      </Panel>
      <Panel title="Your partner">
        {pairing === "paired" && partner ? (
          <>
          <div className="flex items-center gap-3">
            <MascotBadge kind={mascotsFor(me.timeZone, partner.timeZone).partner} size={40} className="bg-both-50" />
            <p className="text-[0.9375rem]" data-testid="partner">
              <strong className="font-semibold">{partner.displayName}</strong>
              <span className="text-ink-muted"> · {placeFor(partner.timeZone)}</span>
            </p>
          </div>
          <div className="mt-5 border-t border-rule pt-5">
            <CoupleNameForm name={coupleName} placeholder={`${me.displayName} & ${partner.displayName}`} />
          </div>
          </>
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
      {pairing === "paired" && <CalendarPanel />}
    </>
  );
}

async function CalendarPanel() {
  const feed = await runDomainFunction(getCalendarFeed, {}, await getDomainContext());
  return (
    <Panel title="Calendar subscription" id="calendar">
      <CalendarFeed createdAt={feed.createdAt} />
    </Panel>
  );
}
