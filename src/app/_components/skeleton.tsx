/** Placeholder panels while the account streams in. */
export function PanelSkeleton({ count = 1 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Loading" className="space-y-4">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="h-40 animate-pulse rounded-xl bg-card ring-1 ring-foreground/[0.07]" />
      ))}
    </div>
  );
}
