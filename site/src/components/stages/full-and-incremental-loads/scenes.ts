// The captured PostgreSQL run (scripts/capture_patterns.py p01): seven loads, one step each.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p01.json";

export { capture };

/** [ride_id, fare, version, "HH:MM", deleted?] as the capture writes a row. */
type Row = (string | number | boolean)[];
export const ids = (rows: Row[]) => rows.map((r) => String(r[0]));

export type Load = {
  title: string;
  text: string;
  mark: string;
  read: { ride: string; fare: string; version: number; stamp: string; outcome: string }[];
};

type Captured = { since: string | null; watermark_before: string | null; watermark_after: string | null; read: Row[]; outcomes: object };

function load(title: string, run: Captured, text?: string): Load {
  const outcomes = run.outcomes as Record<string, string>;
  const [before, after] = [run.watermark_before ?? "none", run.watermark_after ?? "none"];
  return {
    title,
    text: text ?? (run.since ? `The run reads rides stamped after ${run.since}.` : "No watermark yet, so the run reads every ride."),
    mark: before === after ? `watermark: ${after}, unchanged` : `watermark: ${before} to ${after}`,
    read: run.read.map(([ride, fare, version, stamp]) => ({
      ride: String(ride), fare: String(fare), version: Number(version), stamp: String(stamp), outcome: outcomes[String(ride)],
    })),
  };
}

const { s1, s2, s3, s4 } = capture;

export const LOADS: Load[] = [
  load("First run", s1.run),
  load("Next run, 10 minute overlap", s2.run),
  load("r05 is still being written", s3.while_open, `r05 is not committed. The run reads rides stamped after ${s3.while_open.since}.`),
  load("r05 committed, no overlap", s3.without_overlap, `Tried without the overlap, after ${s3.without_overlap.since}, then rolled back.`),
  load("r05 committed, with overlap", s3.with_overlap),
  load("r07 committed with an older stamp", s3.after_r07, `r07 is stamped 09:50. The run reads rides stamped after ${s3.after_r07.since}.`),
  load("An old extract is applied again", s4, "The rows kept from the first run are applied a second time."),
];

export const scene: Scene = {
  id: "full-and-incremental-loads",
  name: "Seven loads",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...LOADS.map((l, i) => ({ id: `load-${i + 1}`, title: l.title, text: l.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The loads" }] };
