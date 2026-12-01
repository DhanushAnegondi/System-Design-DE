// The linking and id rules, and the sizes, of the Customer 360 question, from content/claims/g17.md. Nothing is run:
// the rows are an illustration of the rules, the sizes arithmetic from assumed inputs.

export type Rec = { key: string; email?: string; phone?: string };
export type Change = { add: Rec } | { remove: string };

/**
 * Applies the changes in arrival order and answers who is which customer.
 * shortcut: no shared-value limit (claim 17), which no illustration here reaches.
 */
export function resolve(changes: readonly Change[]) {
  const records = new Map<string, Rec>(); // insertion order is "earliest seen"
  const anchors: (string | null)[] = []; // anchors[n] belongs to customer id C(n+1); ids are never reused
  let customers: Record<string, string> = {};
  let aliases: Record<string, string> = {};
  const name = (n: number) => `C${n + 1}`;

  for (const change of changes) {
    if ("add" in change) records.set(change.add.key, change.add);
    else {
      records.delete(change.remove);
      // Move deleted anchors, lowest id first, inside the previous group of the deleted record.
      const group = [...records.keys()].filter((k) => customers[k] === customers[change.remove]);
      anchors.forEach((anchor, n) => {
        if (anchor === change.remove) anchors[n] = group.find((k) => !anchors.includes(k)) ?? group[0] ?? null;
      });
    }

    // Groups: connected by a shared email or phone, directly or through others.
    const groups: Rec[][] = [];
    for (const record of records.values()) {
      const linked = groups.filter((g) => g.some((o) => (record.email && o.email === record.email) || (record.phone && o.phone === record.phone)));
      for (const g of linked) groups.splice(groups.indexOf(g), 1);
      groups.push([...linked.flat(), record]);
    }

    customers = {};
    aliases = {};
    for (const group of groups) {
      const keys = [...records.keys()].filter((k) => group.some((r) => r.key === k));
      let held = anchors.flatMap((anchor, n) => (anchor !== null && keys.includes(anchor) ? [n] : []));
      if (!held.length) held = [anchors.push(keys[0]) - 1];
      const [winner, ...others] = held;
      for (const k of keys) customers[k] = name(winner);
      for (const n of others) aliases[name(n)] = name(winner);
    }
  }

  return { customers, aliases, removed: anchors.flatMap((anchor, n) => (anchor === null ? [name(n)] : [])) };
}

/** Sam Lee's four source records, in the order they are first seen. */
export const SAM: (Rec & { system: string })[] = [
  { key: "S1", system: "shop", email: "sam@example.com" },
  { key: "B9", system: "billing", email: "s.lee@work.example" },
  { key: "H3", system: "support", phone: "555-0100" },
  { key: "A7", system: "app", email: "sam@example.com", phone: "555-0100" },
];

/** The changes behind each step of the stage: four arrivals, then A7 deleted. */
export const STEPS: Change[] = [...SAM.map((add) => ({ add })), { remove: "A7" }];

export const pairs = (n: number) => (n * (n - 1)) / 2;

// Assumed records by source: CRM, shop, app, billing, support.
const RECORDS = 2_000_000 + 5_000_000 + 3_000_000 + 1_500_000 + 500_000;

export function sizes(times: number) {
  const records = RECORDS * times;
  const customers = Math.round(records / 2.4);
  const changed = records / 100;
  return {
    records,
    pairs: pairs(records),
    identifiers: records * 2,
    customers,
    changed,
    regrouped: Math.round(changed * 2.4),
    republishSeconds: customers / 1_000,
  };
}
