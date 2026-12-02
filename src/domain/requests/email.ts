import { DateTime } from "luxon";
import type { NewCall } from "../calls/store";
import { inPlace } from "@/lib/place";

/*
 * The emails sent for call requests: plain text plus a small HTML version
 * (inline styles only, every user-provided value escaped). Times are written
 * on both clocks, each with its place, never as a bare offset.
 */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** One line per clock: "Thu 3 Dec, 13:00–13:30 in Mexico". Weekly calls say so. */
export function whenLines(call: NewCall, zones: string[]): string[] {
  const start = Date.parse(call.startsAt);
  const end = start + call.durationMin * 60_000;
  return zones.map((zone) => {
    const a = DateTime.fromMillis(start, { zone });
    const b = DateTime.fromMillis(end, { zone });
    const prefix = call.recurrence === "weekly" ? `Every ${a.toFormat("cccc")} from ${a.toFormat("d LLL")}` : a.toFormat("cccc d LLLL");
    return `${prefix}, ${a.toFormat("HH:mm")}–${b.toFormat("HH:mm")} ${inPlace(zone)}`;
  });
}

interface Person {
  name: string;
  timeZone: string;
}

function layout(title: string, lines: string[], note: string | null, button: { label: string; href: string }, footer: string): string {
  const rows = lines.map((l) => `<p style="margin:0 0 6px;font-size:16px;color:#1c3354">${escapeHtml(l)}</p>`).join("");
  const quote = note
    ? `<p style="margin:16px 0 0;padding:12px 14px;border-left:3px solid #2a9d8f;background:#eef7f6;font-size:15px;color:#1c3354">“${escapeHtml(note)}”</p>`
    : "";
  return `<!DOCTYPE html><html lang="en"><body style="margin:0;padding:24px;background:#f4f7fa;font-family:-apple-system,Segoe UI,Roboto,sans-serif">
<div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:20px;padding:28px">
<p style="margin:0 0 4px;font-size:13px;font-weight:700;letter-spacing:.04em;color:#1e4e8c">CALLMENOW</p>
<h1 style="margin:0 0 16px;font-size:22px;line-height:1.25;color:#1c3354">${escapeHtml(title)}</h1>
${rows}${quote}
<p style="margin:24px 0 0"><a href="${escapeHtml(button.href)}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#1e4e8c;color:#ffffff;font-weight:600;text-decoration:none">${escapeHtml(button.label)}</a></p>
<p style="margin:24px 0 0;font-size:13px;color:#5b6b80">${escapeHtml(footer)}</p>
</div></body></html>`;
}

/** "Ana would like a call on Thu 3 Dec": sent to the partner who is asked. */
export function callRequestEmail(input: { from: Person; to: Person; call: NewCall; note: string | null; appUrl: string }) {
  const start = DateTime.fromMillis(Date.parse(input.call.startsAt), { zone: input.to.timeZone });
  const subject = `${input.from.name} would like a ${input.call.recurrence === "weekly" ? "weekly call" : "call"} on ${start.toFormat("ccc d LLL")}`;
  const lines = whenLines(input.call, [input.to.timeZone, input.from.timeZone]);
  lines[0] = `${lines[0]} (your time)`;
  lines[1] = `${lines[1]} (${input.from.name}’s time)`;
  const href = `${input.appUrl}/home#requests`;
  const footer = "You get this because you and your partner use CallMeNow. Open the app to accept or decline.";
  const text = [
    `${subject}.`,
    "",
    ...lines,
    `Length: ${input.call.durationMin} min`,
    ...(input.note ? ["", `“${input.note}”`] : []),
    "",
    `Accept or decline in CallMeNow: ${href}`,
    "",
    footer,
  ].join("\n");
  return { subject, text, html: layout(subject, [...lines, `Length: ${input.call.durationMin} min`], input.note, { label: "Accept or decline", href }, footer) };
}

/** "Ben accepted your call": sent back to the person who asked. */
export function callAnswerEmail(input: { from: Person; to: Person; call: NewCall; accepted: boolean; appUrl: string }) {
  const start = DateTime.fromMillis(Date.parse(input.call.startsAt), { zone: input.to.timeZone });
  const subject = input.accepted
    ? `${input.from.name} said yes: call on ${start.toFormat("ccc d LLL")} is booked`
    : `${input.from.name} can’t make the call on ${start.toFormat("ccc d LLL")}`;
  const lines = whenLines(input.call, [input.to.timeZone, input.from.timeZone]);
  lines[0] = `${lines[0]} (your time)`;
  lines[1] = `${lines[1]} (${input.from.name}’s time)`;
  const href = `${input.appUrl}${input.accepted ? "/calls" : "/home"}`;
  const label = input.accepted ? "See your calls" : "Find another time";
  const footer = input.accepted
    ? "Add it to your calendar from the Calls page to get a reminder 15 minutes before."
    : "Open CallMeNow to find another time you’re both free.";
  const text = [`${subject}.`, "", ...lines, "", `${label}: ${href}`, "", footer].join("\n");
  return { subject, text, html: layout(subject, lines, null, { label, href }, footer) };
}
