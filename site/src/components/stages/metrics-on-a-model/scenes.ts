// M9's figures, computed by src/sdde/metrics.py (scripts/build_metrics.py) from the captured SaaS month-end rows.
// One walkthrough step per month end. No semantic layer or dbt was run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import computed from "@/generated/modeling/metrics.json";

export { computed };

export const MONTHS = [
  { key: "20260731", short: "31 Jul", long: "31 July" },
  { key: "20260831", short: "31 Aug", long: "31 August" },
  { key: "20260930", short: "30 Sep", long: "30 September" },
] as const;

export const fmt = (value: string | number) => Number(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const cents = MONTHS.map((m) => Math.round(Number(computed.months[m.key].total.mrr) * 100));

/** Sum, closing and average of the first `count` month ends, added in cents. */
export function soFar(count: number) {
  const seen = cents.slice(0, count);
  const sum = seen.reduce((a, b) => a + b, 0);
  return { sum: fmt(sum / 100), closing: fmt(seen[count - 1] / 100), average: fmt(Math.round(sum / count) / 100) };
}

const SAID = [
  "With one month end, all three rules give the same figure.",
  "The sum has nearly doubled, though the business has not. Closing moves to the new month.",
  "Three rules, three answers: only the rule's name tells them apart.",
];

export const scene: Scene = {
  id: "metrics-on-a-model",
  name: "Three month ends",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MONTHS.map((m, i) => ({ id: m.key, title: `${m.long}: MRR ${fmt(computed.months[m.key].total.mrr)}`, text: SAID[i], zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Month ends" }] };
