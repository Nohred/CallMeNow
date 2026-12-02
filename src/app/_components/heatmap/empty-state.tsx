import Link from "next/link";
import { EmptyScene } from "@/components/illustrations";
import { buttonClass, surfaceClass } from "../styles";

/**
 * What the heatmap card shows before either person has painted a typical
 * week: a ghost of the grid behind the mascots and one clear next step.
 */
export function HeatmapEmptyState({
  partnerName,
  waitingFor = "both",
}: {
  partnerName: string;
  /** Who still has to paint a typical week. */
  waitingFor?: "both" | "me" | "partner";
}) {
  const lead =
    waitingFor === "partner"
      ? `Your week is saved. As soon as ${partnerName} paints theirs, the hours you’re both free light up here in teal.`
      : waitingFor === "me"
        ? `${partnerName} has painted their week. Paint yours and the hours you’re both free light up here in teal.`
        : `Once you and ${partnerName} each paint a typical week, the hours you’re both free light up here in teal.`;
  return (
    <section aria-labelledby="week-empty" className={`${surfaceClass} relative overflow-hidden px-5 py-8 shadow-float sm:px-10 sm:py-12`}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 grid grid-cols-[repeat(24,1fr)] grid-rows-7 gap-[3px] p-3 opacity-60 [mask-image:radial-gradient(ellipse_at_center,transparent_25%,black_80%)] sm:gap-1 sm:p-5"
      >
        {Array.from({ length: 7 * 24 }, (_, i) => (
          <span key={i} className="rounded-[4px] bg-busy" />
        ))}
      </div>
      <div className="relative mx-auto flex max-w-[26rem] flex-col items-center text-center">
        <EmptyScene />
        <h2 id="week-empty" className="mt-4 text-[1.25rem] font-bold tracking-[-0.01em] text-balance">
          {waitingFor === "partner" ? `Waiting for ${partnerName}’s week` : "Your week is still a blank page"}
        </h2>
        <p className="mt-2 text-ink-muted text-pretty">{lead}</p>
        <Link href="/week" className={buttonClass(waitingFor === "partner" ? "secondary" : "primary", "mt-6")}>
          {waitingFor === "partner" ? "Review my week" : "Paint my week"}
        </Link>
      </div>
    </section>
  );
}
