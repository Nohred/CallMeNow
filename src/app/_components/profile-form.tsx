"use client";

import { useActionState, useEffect, useMemo, useState } from "react";
import { saveProfile } from "@/app/_actions/account";
import { idle } from "@/app/_actions/state";
import { Field, FormMessage, SubmitButton, inputClass } from "./form";

const SUGGESTED = ["America/Mexico_City", "Europe/Amsterdam"];

const SELECT_ARROW = {
  backgroundImage:
    "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' fill='none' stroke='%235b6680' stroke-width='1.6'%3E%3Cpath d='m1 1.5 5 5 5-5'/%3E%3C/svg%3E\")",
  backgroundSize: "12px 8px",
  backgroundPosition: "right 0.9rem center",
} as const;

const label = (tz: string) => tz.replace(/_/g, " ").replace(/\//g, " / ");

/**
 * Name + time zone. When `suggestDeviceZone` is set (first visit, zone still
 * the default UTC), the picker starts on the zone this device reports.
 */
export function ProfileForm({
  displayName,
  timeZone,
  timeZones,
  suggestDeviceZone = false,
  submitLabel = "Save",
}: {
  displayName: string;
  timeZone: string;
  timeZones: string[];
  suggestDeviceZone?: boolean;
  submitLabel?: string;
}) {
  const [state, action] = useActionState(saveProfile, idle);
  const options = useMemo(
    () => (timeZones.includes(timeZone) ? timeZones : [timeZone, ...timeZones]),
    [timeZones, timeZone],
  );
  const [zone, setZone] = useState(timeZone);
  const [deviceZone, setDeviceZone] = useState<string | null>(null);

  useEffect(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!options.includes(detected)) return;
    // Reading the device zone is only possible after mount; syncing it into state is the point.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setDeviceZone(detected);
    if (suggestDeviceZone) setZone(detected);
  }, [suggestDeviceZone, options]);

  const suggested = [...new Set([deviceZone, ...SUGGESTED].filter((tz): tz is string => !!tz && options.includes(tz)))];

  return (
    <form action={action} className="space-y-4" noValidate>
      <Field label="Your name" hint="What your partner sees." error={state.fieldErrors?.displayName}>
        {(props) => (
          <input
            {...props}
            name="displayName"
            defaultValue={displayName}
            autoComplete="given-name"
            maxLength={60}
            required
            className={inputClass}
          />
        )}
      </Field>
      <Field
        label="Your time zone"
        hint={
          deviceZone && deviceZone !== zone ? (
            <>
              This device is set to {label(deviceZone)}.{" "}
              <button type="button" onClick={() => setZone(deviceZone)} className="font-medium text-primary underline underline-offset-2">
                Use it
              </button>
            </>
          ) : (
            "Change it when you travel. Your week stays in local time."
          )
        }
        error={state.fieldErrors?.timeZone}
      >
        {(props) => (
          <select
            {...props}
            name="timeZone"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            className={`${inputClass} appearance-none bg-no-repeat pr-9`}
            style={SELECT_ARROW}
          >
            <optgroup label="Suggested">
              {suggested.map((tz) => (
                <option key={`s-${tz}`} value={tz}>
                  {label(tz)}
                </option>
              ))}
            </optgroup>
            <optgroup label="All time zones">
              {options
                .filter((tz) => !suggested.includes(tz))
                .map((tz) => (
                  <option key={tz} value={tz}>
                    {label(tz)}
                  </option>
                ))}
            </optgroup>
          </select>
        )}
      </Field>
      <FormMessage status={state.status} message={state.message} />
      <SubmitButton pendingLabel="Saving…" className="w-full sm:w-auto">
        {submitLabel}
      </SubmitButton>
    </form>
  );
}

