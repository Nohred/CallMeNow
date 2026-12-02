import { EmptyScene } from "@/components/illustrations";
import { surfaceClass } from "./styles";

/** Placeholder panels while the account streams in: a mascot and a short message, then soft panels. */
export function PanelSkeleton({ count = 1 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      <div className={`${surfaceClass} flex items-center gap-4 p-5 shadow-rest`}>
        <EmptyScene size="sm" />
        <p className="anim-pulse-soft text-[0.9375rem] font-medium text-ink-muted">Catching the tide…</p>
      </div>
      {Array.from({ length: count - 1 }, (_, i) => (
        <div key={i} className={`${surfaceClass} h-36 bg-surface/70`} />
      ))}
    </div>
  );
}
