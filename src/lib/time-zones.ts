import "server-only";
import { IANAZone } from "luxon";

/** IANA zones offered in the profile picker. Built on the server so the list matches on hydration. */
export function listTimeZones(): string[] {
  const all = Intl.supportedValuesOf("timeZone").filter((tz) => IANAZone.isValidZone(tz));
  return [...new Set(["UTC", ...all])].sort();
}
