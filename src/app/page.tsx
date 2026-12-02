import Link from "next/link";
import { DayBars } from "./_components/day-bars";
import { PageShell } from "./_components/shell";
import { buttonClass, surfaceClass } from "./_components/styles";

const COMING = [
  "Paint your typical week in under two minutes.",
  "See the next 14 days of shared free time, on your own clock.",
  "Book a call that lands in both phone calendars with an alarm.",
];

export default function Home() {
  return (
    <PageShell
      hero={
        <div className="pb-2">
          <h1 className="text-[2rem] leading-[1.08] font-extrabold tracking-[-0.025em] text-balance sm:text-[2.5rem]">
            Find the hours you’re both free.
          </h1>
          <p className="mt-3 max-w-[30rem] text-[1.0625rem] leading-relaxed text-wave-text">
            One of you is in Mexico, the other in the Netherlands. CallMeNow lines up both of your weeks and shows when
            you can talk, in your own time.
          </p>
          <Link href="/sign-in" className={buttonClass("primary", "mt-6 w-full sm:w-auto")}>
            Sign in
          </Link>
        </div>
      }
    >
      <div className={`${surfaceClass} mt-2 p-5 shadow-float sm:p-7`}>
        <DayBars />
      </div>

      <section aria-labelledby="coming" className="mt-8 px-1">
        <h2 id="coming" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
          Being built now
        </h2>
        <ol className="mt-3 space-y-3 text-[0.9375rem] leading-snug">
          {COMING.map((item, index) => (
            <li key={item} className="flex gap-3">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-both-50 text-[0.8125rem] font-bold text-both-700 tabular-nums">
                {index + 1}
              </span>
              <span className="pt-0.5">{item}</span>
            </li>
          ))}
        </ol>
      </section>
    </PageShell>
  );
}
