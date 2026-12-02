import { DateTime } from "luxon";
import { surfaceClass } from "@/app/_components/styles";
import { MascotBadge } from "@/components/illustrations";
import type { MascotKind } from "@/lib/mascot";

export interface ComingUpItem {
  who: "me" | "partner";
  date: string;
  note: string | null;
  /** e.g. "busy 08:00–20:00". */
  description: string;
}

/**
 * Upcoming exceptions (trips, exams, parties) of both people, so nobody is
 * surprised. Hidden when there are none.
 */
export function ComingUp({
  items,
  me,
  partner,
}: {
  items: ComingUpItem[];
  me: { name: string; mascot: MascotKind };
  partner: { name: string; mascot: MascotKind };
}) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="coming-up" className={`${surfaceClass} -mx-2 px-4 py-5 shadow-rest sm:mx-0 sm:p-7`}>
      <h2 id="coming-up" className="text-[1.1875rem] font-bold tracking-[-0.01em]">
        Coming up
      </h2>
      <p className="mt-0.5 text-sm text-ink-muted">Days that don’t follow the usual week, for either of you.</p>
      <ul className="mt-3 divide-y divide-rule">
        {items.map((item) => {
          const person = item.who === "me" ? me : partner;
          return (
            <li key={`${item.who}-${item.date}`} className="flex items-center gap-3 py-3">
              <MascotBadge kind={person.mascot} size={30} />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">
                  {DateTime.fromISO(item.date).toFormat("cccc d LLLL")}
                  {item.note ? <span className="font-normal"> · {item.note}</span> : null}
                </p>
                <p className="text-sm text-ink-muted">
                  {item.who === "me" ? "You" : person.name}: {item.description}
                </p>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
