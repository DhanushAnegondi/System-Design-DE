// The night the load stopped, one pass at a time (content/claims/g14.md, PQ-10). Every figure is read from the DuckDB
// run in data/pipeline-observability-at-500, a seeded registry of 14 pipelines. The ready frame is "nothing yet".
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import night from "@/generated/observability/at-500.json";
import type { Trace } from "@/player/types";

export const count = (n: number) => n.toLocaleString("en-US");
export const clock = (iso: string) => iso.slice(11, 16);

type Pass = {
  as_of: string;
  late_periods: number;
  late_pipelines: number;
  roots: readonly string[];
  alerts_opened: readonly string[];
  alerts_closed: readonly (readonly string[])[];
  /** [pipeline, team, page tier, route] */
  notify: readonly (readonly [string, string, number, string])[];
};

const tiers: Record<string, number> = night.page_tiers;
// The JSON types an empty list as never[]: one cast, with the shape the capture writes.
const timeline = night.timeline as unknown as Pass[];
const recovery = night.recovery.passes as unknown as Pass[];
/** The passes the stage shows: four of the night, then the three after the root delivers. */
const PASSES: readonly Pass[] = [timeline[0], timeline[1], timeline[3], timeline[5], ...recovery];

export const BOXES = [
  { id: "late", title: "Late now" },
  { id: "roots", title: "Grouped by root" },
  { id: "sent", title: "Sent" },
] as const;
export type Box = (typeof BOXES)[number]["id"];
type Rows = readonly (readonly [string, string])[];

export type Frame = { rows: Record<Box, Rows>; focus: readonly Box[] };

const none = "-";
const blank: Frame["rows"] = {
  late: [["pass at", none], ["late periods", none], ["late pipelines", none]],
  roots: [["roots", none], ["page tier", none], ["alerts open", none]],
  sent: [["this pass", none], ["pages so far", none], ["tickets so far", none]],
};

const rootsText = (roots: readonly string[]) => (roots.length === 0 ? "none" : roots.length === 1 ? roots[0] : `${roots.length} dependents`);
const tierText = (roots: readonly string[]) => {
  if (roots.length === 0) return none;
  const found = [...new Set(roots.map((r) => tiers[r]))].sort();
  return found.length === 1 ? String(found[0]) : `${found[0]} to ${found[found.length - 1]}`;
};

const MADE = (() => {
  let open = 0;
  let pages = 0;
  let tickets = 0;
  return PASSES.map((p): Frame["rows"] => {
    open += p.alerts_opened.length - p.alerts_closed.length;
    const sentPages = p.notify.filter((n) => n[3] === "page").length;
    const sentTickets = p.notify.length - sentPages;
    pages += sentPages;
    tickets += sentTickets;
    const now = p.notify.length === 0 ? "nothing" : [sentPages && `${sentPages} page`, sentTickets && `${sentTickets} tickets`].filter(Boolean).join(", ");
    return {
      late: [["pass at", clock(p.as_of)], ["late periods", count(p.late_periods)], ["late pipelines", String(p.late_pipelines)]],
      roots: [["roots", rootsText(p.roots)], ["page tier", tierText(p.roots)], ["alerts open", String(open)]],
      sent: [["this pass", now], ["pages so far", String(pages)], ["tickets so far", String(tickets)]],
    };
  });
})();

const same = (a: Rows, b: Rows) => JSON.stringify(a) === JSON.stringify(b);
/** What is on screen at each step; frame 0 is "nothing yet". The focus is the boxes whose rows differ from the step before. */
export const FRAMES: readonly Frame[] = [blank, ...MADE].map((rows, i, all) => ({
  rows,
  focus: i === 0 ? [] : BOXES.map((b) => b.id).filter((id) => !same(all[i - 1][id], rows[id])),
}));

const [a, b, c, d, e, f, g] = PASSES;
const first = a.notify[0];
const second = g.notify[0];

// A caption is at most 90 characters, so the read-out stays within 3 lines on a phone (MI-3).
const STEPS = [
  ["First pass", `${clock(a.as_of)}. ${a.late_periods} late periods, one root: ${a.roots[0]}, page tier ${tiers[a.roots[0]]}. The ${first[1]} team is paged.`],
  ["Same root", `${clock(b.as_of)}. ${b.late_periods} late periods, the same root. Nothing new is sent.`],
  ["Still one alert", `${clock(c.as_of)}. ${c.late_periods} late periods, one alert still open. Nothing new is sent.`],
  ["Peak", `${clock(d.as_of)}. ${d.late_periods} late periods in ${d.late_pipelines} pipelines are one alert, for ${d.roots[0]}.`],
  ["Root delivers", `${d.roots[0]} delivers at ${clock(night.recovery.delivered_at)}. At ${clock(e.as_of)} no root is left and the alert closes.`],
  ["Held", `${clock(f.as_of)}. ${f.late_periods} late periods, still no root: the 30 minute hold has not ended.`],
  ["Hold ends", `${clock(g.as_of)}. Dependents still late are roots: ${g.alerts_opened.length} alerts, and ${second[0]} pages ${second[1]}.`],
] as const;

const PHASES = [
  { id: "night", label: "The night" },
  { id: "delivery", label: "Delivery" },
  { id: "hold", label: "Hold ends" },
];
const PHASE_OF = ["night", "night", "night", "night", "delivery", "delivery", "hold"];

const scene: Scene = {
  id: "pipeline-observability-at-500",
  name: "The night the load stopped",
  note: "",
  items: [],
  frames: [{ id: "ready", title: "", text: "", zones: [], at: {} }, ...STEPS.map(([title, text], i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} }))],
};
const base = sceneTrace(scene);
// The cast is safe: there are always three phases.
export const trace: Trace = {
  ...base,
  phases: PHASES as unknown as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: PHASE_OF[i] })) as Trace["steps"],
};
export const CAPTIONS = STEPS.map(([, text]) => text);
