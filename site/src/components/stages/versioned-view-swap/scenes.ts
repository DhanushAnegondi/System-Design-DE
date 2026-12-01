// The captured PostgreSQL run (scripts/capture_patterns.py p11): five walkthrough steps on one price change.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p11.json";

export { capture };

/** [zone, cents a minute], as the capture lists a row. */
export type Rates = (string | number)[][];
export const rates = (rows: unknown) => rows as Rates;
export const listed = (rows: unknown) => rates(rows).map(([zone, cents]) => `${zone} ${cents}`).join(", ");
export const north = (rows: unknown) => rates(rows).find(([zone]) => zone === "north")![1];
export const held = (r: { live_version: number; highest_version: number }) => `live ${r.live_version}, highest ${r.highest_version}`;

const { s1, s2, s5 } = capture;
export const v1 = rates(s2.rates_v1_after);
export const v2 = rates(s1.rates_v2);

export type SwapFrame = Frame & { live: 1 | 2; built: boolean; release: string; reads: string | number; said?: string };

type Rest = Pick<SwapFrame, "live" | "built" | "release" | "reads" | "said">;
const frame = (id: string, title: string, text: string, rest: Rest): SwapFrame => ({ id, title, text, zones: [], at: {}, ...rest });

// The schema starts both numbers at 1.
const start = held({ live_version: 1, highest_version: 1 });

const frames: SwapFrame[] = [
  frame("ready", "", "", { live: 1, built: false, release: start, reads: north(v1) }),
  frame("build", "Build the new list beside the old", "rates_v2 is built while riders still read rates_v1.", { live: 1, built: true, release: start, reads: north(s1.view) }),
  frame("check", "Check it before anyone reads it", "Our rule: all three zones present, one price each and above zero. rates_v2 passes.", { live: 1, built: true, release: start, reads: north(s1.view), said: "rates_v2 passes the checks" }),
  frame("swap", "Switch what the view reads", "One transaction records the new live version and replaces the view. Neither table's rows are touched.", { live: 2, built: true, release: held(s2.release), reads: north(s2.view), said: `${s2.rows_changed} release row changed` }),
  frame("back", "Roll back", "The same switch, pointed at the kept rates_v1. The highest number stays 2.", { live: 1, built: true, release: held(s5.roll_back.release), reads: north(s5.roll_back.view), said: "rates_v1 is live again" }),
  frame("late", "A late retry of the publish", "The first publish is sent again. Version 2 is not above the highest number, so nothing changes.", { live: 1, built: true, release: held(s5.retry.release), reads: north(s5.retry.view), said: `retry: ${s5.retry.rows_changed} rows changed` }),
];

export const scene: Scene & { frames: SwapFrame[] } = {
  id: "versioned-view-swap",
  name: "One price change",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One price change" }] };
