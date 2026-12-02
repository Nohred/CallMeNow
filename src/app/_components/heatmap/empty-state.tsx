import { EmptyScene } from "@/components/illustrations";
import { surfaceClass } from "../styles";

/**
 * What the heatmap card shows before either person has painted a typical
 * week: a ghost of the grid behind the mascots and one clear next step.
 */
export function HeatmapEmptyState({ partnerName }: { partnerName: string }) {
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
          Your week is still a blank page
        </h2>
        <p className="mt-2 text-ink-muted text-pretty">
          Once you and {partnerName} each paint a typical week, the hours you’re both free light up here in teal.
        </p>
        <button type="button" disabled className="mt-6 inline-flex h-12 items-center rounded-control bg-secondary px-5 text-[0.9375rem] font-semibold text-ink-muted">
          Painting your week arrives in the next update
        </button>
      </div>
    </section>
  );
}
