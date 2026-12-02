import type { MascotKind } from "@/lib/mascot";
import { Clownfish } from "./clownfish";
import { Sauropod } from "./sauropod";

/** A person's mascot as a small round badge, e.g. next to their name. */
export function MascotBadge({ kind, size = 36, className }: { kind: MascotKind; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-grid shrink-0 place-items-center rounded-full bg-surface/80 ring-1 ring-outline/10 ${className ?? ""}`}
      style={{ width: size, height: size }}
    >
      {kind === "fish" ? <Clownfish size={size * 0.72} /> : <Sauropod size={size * 0.78} className="translate-y-[1px]" />}
    </span>
  );
}
