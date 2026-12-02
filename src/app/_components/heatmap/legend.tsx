import { MascotBadge } from "@/components/illustrations";
import type { MascotKind } from "@/lib/mascot";
import { inPlace } from "@/lib/place";
import { CellGlyph, cellSurface, type SwatchKind } from "./cell-style";

const ITEMS: { kind: SwatchKind; label: string }[] = [
  { kind: "both", label: "Both free" },
  { kind: "best", label: "Both free, 2 h or more" },
  { kind: "one", label: "Only one free" },
  { kind: "busy", label: "Busy" },
  { kind: "asleep", label: "Asleep" },
  { kind: "booked", label: "Booked call" },
];

export function Legend({
  people,
  showUnmarked = false,
}: {
  people: { name: string; timeZone: string; mascot: MascotKind }[];
  showUnmarked?: boolean;
}) {
  const items = showUnmarked ? [...ITEMS, { kind: "unmarked" as const, label: "Not marked yet" }] : ITEMS;
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-[0.8125rem] font-medium text-ink-muted" aria-label="Legend">
        {items.map((item) => (
          <li key={item.kind} className="flex items-center gap-1.5">
            <span className={cellSurface(item.kind, "size-[18px]")}>
              <CellGlyph kind={item.kind} size={10} />
            </span>
            {item.label}
          </li>
        ))}
      </ul>
      <ul className="flex flex-wrap gap-x-5 gap-y-2 text-[0.8125rem]" aria-label="Who is who">
        {people.map((p) => (
          <li key={p.name} className="flex items-center gap-2">
            <MascotBadge kind={p.mascot} size={26} />
            <span>
              <span className="font-semibold">{p.name}</span>
              <span className="text-ink-muted"> {inPlace(p.timeZone)}</span>
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
