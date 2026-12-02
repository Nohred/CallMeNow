import Link from "next/link";
import { DayBars } from "./_components/day-bars";
import { buttonClass } from "./_components/styles";

const COMING = [
  "Paint your typical week in under two minutes.",
  "See the next 14 days of shared free time, on your own clock.",
  "Book a call that lands in both phone calendars with an alarm.",
];

export default function Home() {
  return (
    <>
      <section className="pt-10">
        <h1 className="text-[2.125rem] leading-[1.08] font-bold tracking-[-0.025em] text-balance">
          Find the hours you’re both free.
        </h1>
        <p className="mt-4 max-w-[30rem] text-[1.0625rem] leading-relaxed text-ink-muted">
          One of you is in Mexico City, the other in Amsterdam. CallMeNow lines up both of your weeks
          and shows when you can talk, in your own time.
        </p>
        <Link href="/sign-in" className={buttonClass("primary", "mt-7 w-full sm:w-auto")}>
          Sign in
        </Link>
        <DayBars />
      </section>

      <section aria-labelledby="coming" className="mt-12 border-t border-border pt-6">
        <h2 id="coming" className="text-lg font-semibold tracking-[-0.01em]">
          Being built now
        </h2>
        <ol className="mt-3 space-y-2.5 text-[0.9375rem] leading-snug">
          {COMING.map((item, index) => (
            <li key={item} className="flex gap-3">
              <span className="w-4 shrink-0 text-ink-muted tabular-nums">{index + 1}</span>
              <span>{item}</span>
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
