"use client";

import { DateTime } from "luxon";
import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { createNewInvite, joinWithCode, startCoupleAndInvite, type InviteData } from "@/app/_actions/account";
import { idle, type FormState } from "@/app/_actions/state";
import { Field, FormMessage, SubmitButton, buttonClass, inputClass } from "./form";

/**
 * Inviting the partner, for someone who is "solo" (starts a couple + code) or
 * "waiting_for_partner" (new code). Keep it at the same spot in the tree for
 * both states: the page refreshes while waiting, and the freshly created code
 * lives only in this component's state (it is never shown again).
 */
export function InvitePanel({
  pairing,
  timeZone,
  activeUntil,
}: {
  pairing: "solo" | "waiting_for_partner";
  timeZone: string;
  activeUntil: string | null;
}) {
  const [started, startAction] = useActionState(startCoupleAndInvite, idle as FormState<InviteData>);
  const [renewed, renewAction] = useActionState(createNewInvite, idle as FormState<InviteData>);
  const fresh = [started.data, renewed.data]
    .filter((d): d is InviteData => !!d)
    .sort((a, b) => b.expiresAt.localeCompare(a.expiresAt))[0];
  const waiting = pairing === "waiting_for_partner" || !!fresh;

  return (
    <>
      {waiting && <RefreshWhileWaiting />}
      {fresh ? (
        <InviteCode invite={fresh} timeZone={timeZone} />
      ) : pairing === "solo" ? (
        <form action={startAction} className="space-y-3">
          <FormMessage status={started.status} message={started.message} />
          <SubmitButton pendingLabel="Creating code…" className="w-full">
            Create an invite code
          </SubmitButton>
        </form>
      ) : (
        <form action={renewAction} className="space-y-3">
          <p className="text-[0.9375rem] leading-relaxed text-ink-muted">
            {activeUntil
              ? `A code is active until ${formatExpiry(activeUntil, timeZone)}. Codes are shown only once, so if you lost it, make a new one. The old one stops working.`
              : "Your last code expired. Make a new one."}
          </p>
          <FormMessage status={renewed.status} message={renewed.message} />
          <SubmitButton tone={activeUntil ? "secondary" : "primary"} pendingLabel="Creating code…" className="w-full">
            Create a new code
          </SubmitButton>
        </form>
      )}
    </>
  );
}

function InviteCode({ invite, timeZone }: { invite: InviteData; timeZone: string }) {
  const [copied, setCopied] = useState(false);
  const [canShare, setCanShare] = useState(false);
  // navigator.share only exists in the browser (and mostly on phones).
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setCanShare(typeof navigator.share === "function"), []);

  const message = () =>
    `Join me on CallMeNow: sign in at ${window.location.origin} and enter this invite code: ${invite.code}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(invite.code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-lg bg-background px-4 py-4 ring-1 ring-inset ring-border">
        <p className="text-xs font-medium tracking-wide text-ink-muted uppercase">Invite code</p>
        <p
          data-testid="invite-code"
          className="mt-1.5 font-mono text-[1.125rem] leading-snug font-semibold tracking-[0.02em] break-words select-all"
        >
          {invite.code}
        </p>
        <p className="mt-2 text-sm text-ink-muted">
          Works once, until {formatExpiry(invite.expiresAt, timeZone)}. We won’t show it again.
        </p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={copy} className={buttonClass("secondary")}>
          {copied ? "Copied" : "Copy code"}
        </button>
        {canShare ? (
          <button
            type="button"
            onClick={() => navigator.share({ text: message() }).catch(() => undefined)}
            className={buttonClass("primary")}
          >
            Share…
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              window.location.href = `mailto:?subject=${encodeURIComponent("Join me on CallMeNow")}&body=${encodeURIComponent(message())}`;
            }}
            className={buttonClass("primary")}
          >
            Email it
          </button>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {copied ? "Code copied" : ""}
      </p>
    </div>
  );
}

/** Joining a partner's couple with their code. */
export function JoinCouple() {
  const [state, action] = useActionState(joinWithCode, idle);
  return (
    <form action={action} className="space-y-4" noValidate>
      <Field label="Invite code" hint="Spaces, dashes and capitals don’t matter." error={state.fieldErrors?.code}>
        {(props) => (
          <input
            {...props}
            name="code"
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            required
            placeholder="XXXXX-XXXXX-XXXXX-XXXXX-XXXXXX"
            className={`${inputClass} font-mono tracking-[0.02em]`}
          />
        )}
      </Field>
      <FormMessage status={state.status} message={state.fieldErrors?.code ? undefined : state.message} />
      <SubmitButton pendingLabel="Joining…" className="w-full">
        Join
      </SubmitButton>
    </form>
  );
}

/** Re-renders the page every few seconds while the partner is expected to join. */
function RefreshWhileWaiting({ seconds = 8 }: { seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, seconds * 1000);
    return () => clearInterval(id);
  }, [router, seconds]);
  return null;
}

function formatExpiry(iso: string, timeZone: string): string {
  return DateTime.fromISO(iso, { zone: timeZone }).toFormat("ccc d LLL, HH:mm");
}
