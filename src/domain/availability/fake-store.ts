import type { AvailabilityStore, ChangeSource, DayBlock, StoredOverride, StoredPerson, StoredRule } from "./store";

/** In-memory AvailabilityStore for tests; records writes and change_log entries. */
export class FakeAvailabilityStore implements AvailabilityStore {
  log: Array<{ action: string; input: Record<string, unknown>; source: ChangeSource }> = [];
  constructor(
    public me: StoredPerson,
    public partner: StoredPerson | null = null,
  ) {}

  async getSchedules(overridesFrom: string) {
    const view = (p: StoredPerson): StoredPerson => ({
      ...structuredClone(p),
      overrides: p.overrides.filter((o) => o.date >= overridesFrom),
    });
    return { me: view(this.me), partner: this.partner && view(this.partner) };
  }
  async replaceWeeklyRules(rules: StoredRule[], source: ChangeSource, input: Record<string, unknown>) {
    this.me.rules = structuredClone(rules);
    this.log.push({ action: "setWeeklyAvailability", input, source });
  }
  async replaceDayOverrides(
    date: string,
    blocks: Array<DayBlock & { note: string | null }>,
    source: ChangeSource,
    input: Record<string, unknown>,
  ) {
    this.me.overrides = [
      ...this.me.overrides.filter((o) => o.date !== date),
      ...blocks.map((b): StoredOverride => ({ ...b, date })),
    ];
    this.log.push({ action: "addAvailabilityOverride", input, source });
  }
  async clearAvailability(
    scope: "exceptions" | "typicalWeek",
    range: { fromDate: string; toDate: string } | null,
    source: ChangeSource,
    input: Record<string, unknown>,
  ) {
    let removed: number;
    if (scope === "typicalWeek") {
      removed = this.me.rules.length;
      this.me.rules = [];
    } else {
      const keep = this.me.overrides.filter((o) => o.date < range!.fromDate || o.date > range!.toDate);
      removed = this.me.overrides.length - keep.length;
      this.me.overrides = keep;
    }
    this.log.push({ action: "clearAvailability", input, source });
    return removed;
  }
}
