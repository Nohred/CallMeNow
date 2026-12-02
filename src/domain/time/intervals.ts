/**
 * Interval math over half-open [start, end) ranges in epoch milliseconds (UTC).
 * Internal to the domain layer; never exposed as a tool.
 */

export interface Interval {
  start: number;
  end: number;
}

export interface Labeled<T> extends Interval {
  label: T;
}

const byStart = (a: Interval, b: Interval) => a.start - b.start || a.end - b.end;

export function duration(i: Interval): number {
  return i.end - i.start;
}

/** Sorts and merges overlapping or touching intervals. Drops empty ones. */
export function mergeIntervals(items: Interval[]): Interval[] {
  const sorted = items.filter((i) => i.end > i.start).sort(byStart);
  const out: Interval[] = [];
  for (const i of sorted) {
    const last = out.at(-1);
    if (last && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ start: i.start, end: i.end });
  }
  return out;
}

/** Sorts and merges touching/overlapping intervals that share the same label. */
export function mergeLabeled<T>(items: Labeled<T>[]): Labeled<T>[] {
  const sorted = items.filter((i) => i.end > i.start).sort(byStart);
  const out: Labeled<T>[] = [];
  for (const i of sorted) {
    const last = out.at(-1);
    if (last && last.label === i.label && i.start <= last.end) last.end = Math.max(last.end, i.end);
    else out.push({ ...i });
  }
  return out;
}

/** Intersection of two lists of intervals. Inputs need not be sorted or merged. */
export function intersectIntervals(a: Interval[], b: Interval[]): Interval[] {
  const left = mergeIntervals(a);
  const right = mergeIntervals(b);
  const out: Interval[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const x = left[i]!;
    const y = right[j]!;
    const start = Math.max(x.start, y.start);
    const end = Math.min(x.end, y.end);
    if (end > start) out.push({ start, end });
    if (x.end < y.end) i++;
    else j++;
  }
  return out;
}

/** Removes `cut` from every interval, splitting where needed. */
export function subtractInterval<T extends Interval>(items: T[], cut: Interval): T[] {
  return items.flatMap((i) => {
    if (cut.end <= i.start || cut.start >= i.end) return [i];
    const pieces: T[] = [];
    if (i.start < cut.start) pieces.push({ ...i, end: cut.start });
    if (cut.end < i.end) pieces.push({ ...i, start: cut.end });
    return pieces;
  });
}

/** Keeps only the parts of each interval inside `window`. */
export function clipToWindow<T extends Interval>(items: T[], window: Interval): T[] {
  return items
    .map((i) => ({ ...i, start: Math.max(i.start, window.start), end: Math.min(i.end, window.end) }))
    .filter((i) => i.end > i.start);
}
