import { DateTime } from "luxon";
import { localAnchor, type CallTiming } from "./occurrences";

/*
 * iCalendar (RFC 5545) export. One-time calls use UTC times ("Z"). Weekly
 * calls use DTSTART;TZID=<booker's zone> with an RRULE and a VTIMEZONE built
 * from Luxon's offsets, so calendars repeat them at the booker's local time
 * even when the other zone changes clocks. Every event has a 15-minute alarm.
 */

export interface IcsCall extends CallTiming {
  id: string;
  status: "scheduled" | "cancelled";
  createdAt: string;
  updatedAt: string;
}

export interface IcsOptions {
  /** e.g. "Call with Ana". */
  summary: string;
  description?: string;
  url?: string;
  /** Instant written as DTSTAMP; defaults to now. */
  now?: number;
}

const CRLF = "\r\n";
const PRODID = "-//CallMeNow//Calls//EN";

/**
 * Escapes TEXT values (RFC 5545 §3.3.11). Any line break (CR, LF or CRLF)
 * becomes "\n" and other control characters are dropped, so a value can never
 * start a new content line (no property injection through names or notes).
 */
export function escapeText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r\n?|\n/g, "\\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

/** Folds a content line to at most 75 octets per line (RFC 5545 §3.1). */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const bytes = encoder.encode(char).length;
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (size + bytes > limit) {
      parts.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += bytes;
  }
  parts.push(current);
  return parts.join(`${CRLF} `);
}

const utcStamp = (ms: number) => DateTime.fromMillis(ms, { zone: "utc" }).toFormat("yyyyMMdd'T'HHmmss'Z'");
const localStamp = (dt: DateTime) => dt.toFormat("yyyyMMdd'T'HHmmss");

function offsetText(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const abs = Math.abs(minutes);
  return `${sign}${String(Math.floor(abs / 60)).padStart(2, "0")}${String(abs % 60).padStart(2, "0")}`;
}

/** Offset changes of `zone` between two instants, found by scanning days and bisecting to the minute. */
export function offsetTransitions(zone: string, from: number, to: number): Array<{ at: number; before: number; after: number }> {
  const offset = (ms: number) => DateTime.fromMillis(ms, { zone }).offset;
  const out: Array<{ at: number; before: number; after: number }> = [];
  const DAY = 86_400_000;
  for (let t = from; t < to; t += DAY) {
    const a = offset(t);
    const b = offset(t + DAY);
    if (a === b) continue;
    let lo = t;
    let hi = t + DAY;
    while (hi - lo > 60_000) {
      const mid = lo + Math.floor((hi - lo) / 2 / 60_000) * 60_000;
      if (offset(mid) === a) lo = mid;
      else hi = mid;
    }
    out.push({ at: hi, before: a, after: b });
  }
  return out;
}

/** A VTIMEZONE for `zone` covering ten years from `fromMs` (explicit transitions, no RRULE). */
export function buildVTimezone(zone: string, fromMs: number): string[] {
  const start = DateTime.fromMillis(fromMs, { zone }).startOf("year");
  const transitions = offsetTransitions(zone, start.toMillis(), start.plus({ years: 10 }).toMillis());
  const initial = start.offset;
  const lines = ["BEGIN:VTIMEZONE", `TZID:${zone}`];
  // The offset in force at the start of the range.
  lines.push(
    "BEGIN:STANDARD",
    `DTSTART:${localStamp(start)}`,
    `TZOFFSETFROM:${offsetText(initial)}`,
    `TZOFFSETTO:${offsetText(initial)}`,
    "END:STANDARD",
  );
  for (const t of transitions) {
    // DTSTART is the local time just before the change, on the old offset.
    const local = DateTime.fromMillis(t.at, { zone: "utc" }).plus({ minutes: t.before });
    const kind = t.after > t.before ? "DAYLIGHT" : "STANDARD";
    lines.push(
      `BEGIN:${kind}`,
      `DTSTART:${local.toFormat("yyyyMMdd'T'HHmmss")}`,
      `TZOFFSETFROM:${offsetText(t.before)}`,
      `TZOFFSETTO:${offsetText(t.after)}`,
      `END:${kind}`,
    );
  }
  lines.push("END:VTIMEZONE");
  return lines;
}

function eventLines(call: IcsCall, options: IcsOptions, now: number): string[] {
  const updated = Date.parse(call.updatedAt);
  const sequence = Math.max(0, Math.floor((updated - Date.parse(call.createdAt)) / 1000));
  const lines = [
    "BEGIN:VEVENT",
    `UID:${call.id}@callmenow`,
    `DTSTAMP:${utcStamp(now)}`,
    `LAST-MODIFIED:${utcStamp(updated)}`,
    `SEQUENCE:${sequence}`,
  ];
  if (call.recurrence === "weekly") {
    const { date, minutes } = localAnchor(call);
    const local = DateTime.fromISO(date, { zone: call.timeZone }).set({ hour: Math.floor(minutes / 60), minute: minutes % 60 });
    lines.push(`DTSTART;TZID=${call.timeZone}:${localStamp(local)}`, "RRULE:FREQ=WEEKLY");
  } else {
    lines.push(`DTSTART:${utcStamp(Date.parse(call.startsAt))}`);
  }
  lines.push(
    `DURATION:PT${call.durationMin}M`,
    `SUMMARY:${escapeText(options.summary)}`,
    ...(options.description ? [`DESCRIPTION:${escapeText(options.description)}`] : []),
    ...(options.url ? [`URL:${options.url}`] : []),
    `STATUS:${call.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "TRANSP:OPAQUE",
  );
  if (call.status === "scheduled") {
    lines.push(
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeText(`${options.summary} in 15 minutes`)}`,
      "TRIGGER:-PT15M",
      "END:VALARM",
    );
  }
  lines.push("END:VEVENT");
  return lines;
}

/** A complete calendar with one event per call (each with its own summary). */
export function buildCalendar(
  entries: Array<{ call: IcsCall; options: IcsOptions }>,
  meta: { name?: string; method?: "PUBLISH"; now?: number } = {},
): string {
  const now = meta.now ?? Date.now();
  const zones = new Map<string, number>();
  for (const { call } of entries) {
    if (call.recurrence !== "weekly") continue;
    const at = Date.parse(call.startsAt);
    zones.set(call.timeZone, Math.min(zones.get(call.timeZone) ?? at, at));
  }
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODID}`,
    "CALSCALE:GREGORIAN",
    `METHOD:${meta.method ?? "PUBLISH"}`,
    ...(meta.name
      ? [`X-WR-CALNAME:${escapeText(meta.name)}`, "REFRESH-INTERVAL;VALUE=DURATION:PT1H", "X-PUBLISHED-TTL:PT1H"]
      : []),
    ...[...zones.entries()].flatMap(([zone, from]) => buildVTimezone(zone, from)),
    ...entries.flatMap(({ call, options }) => eventLines(call, options, options.now ?? now)),
    "END:VCALENDAR",
  ];
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/**
 * Structural checks used by tests (and the e2e test): CRLF line endings,
 * folded lines of at most 75 octets, balanced BEGIN/END, and the properties
 * every event needs. Returns a list of problems (empty when valid).
 */
export function validateIcs(text: string): string[] {
  const problems: string[] = [];
  if (!text.endsWith(CRLF)) problems.push("does not end with CRLF");
  if (/[^\r]\n/.test(text)) problems.push("bare LF line ending");
  const physical = text.split(CRLF).slice(0, -1);
  const encoder = new TextEncoder();
  physical.forEach((l, i) => encoder.encode(l).length > 75 && problems.push(`line ${i + 1} longer than 75 octets`));
  const lines = text.replace(/\r\n[ \t]/g, "").split(CRLF).filter(Boolean);
  const stack: string[] = [];
  let event: Set<string> | null = null;
  for (const line of lines) {
    const name = line.split(/[;:]/, 1)[0]!;
    if (name === "BEGIN") {
      const what = line.slice(6);
      stack.push(what);
      if (what === "VEVENT") event = new Set();
    } else if (name === "END") {
      const what = line.slice(4);
      if (stack.pop() !== what) problems.push(`unbalanced END:${what}`);
      if (what === "VEVENT" && event) {
        for (const required of ["UID", "DTSTAMP", "DTSTART", "SUMMARY"]) {
          if (!event.has(required)) problems.push(`VEVENT without ${required}`);
        }
        event = null;
      }
    } else if (event && stack.at(-1) === "VEVENT") {
      event.add(name);
    }
  }
  if (stack.length) problems.push(`unclosed ${stack.join(", ")}`);
  if (lines[0] !== "BEGIN:VCALENDAR") problems.push("does not start with BEGIN:VCALENDAR");
  if (!lines.includes("VERSION:2.0")) problems.push("missing VERSION:2.0");
  if (!lines.some((l) => l.startsWith("PRODID:"))) problems.push("missing PRODID");
  return problems;
}
