// M8's captured PostgreSQL run (scripts/capture_events.py): nine deliveries, then a second parse after version 2.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/modeling/events.json";

export { capture };

type Cell = string | number | null;
export const outcomes = (run: Cell[][]) =>
  run.map(([id, version, outcome, reason]) => ({ id: Number(id), version: Number(version), outcome: String(outcome), reason: reason as string | null }));
export const first = outcomes(capture.first_run.outcome);

/** One row per reading element of every delivery: ingest id, event, version, door, probe, time, ->, ->>, ->> temperature_c. */
export const elements = capture.queries.per_delivery.rows as Cell[][];
export const eventOf = (id: number) => String(elements.find((r) => r[0] === id)![1]);

/** Events, reading rows and door seconds for the accepted deliveries of one run. */
export function totals(run: "first_run" | "after_v2", through = 9) {
  const events = outcomes(capture[run].outcome).filter((o) => o.id <= through && o.outcome === "accepted").map((o) => eventOf(o.id));
  const rows = capture[run].event.filter((e) => events.includes(String(e[0])));
  return {
    events: rows.length,
    readings: capture[run].reading.filter((r) => events.includes(String(r[4]))).length,
    door: rows.reduce((sum, e) => sum + Number(e[3]), 0),
  };
}

export const PLACES = ["accepted", "duplicate", "held", "rejected"] as const;

const SAID = [
  "A new event with numbers for both probes: accepted.",
  "A second event from the same fridge: accepted.",
  "One probe sends a JSON null, a failed probe: accepted, with an empty temperature.",
  "The first event again, with other key order and spacing: duplicate, nothing new written.",
  "Version 2 renames the temperature key, and the loader only knows version 1: rejected.",
  "A message read at 09:54 that was sent at 10:20: accepted, and placed by its reading time.",
  "The first event's ID with another door figure: held for a person.",
  "The temperature is the text n/a: rejected.",
  "One probe and time is already written by another event: the whole message is held, its free reading too.",
];

export const scene: Scene = {
  id: "events-and-semi-structured-data",
  name: "Nine deliveries",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...first.map((o, i) => ({ id: `d${o.id}`, title: `d${o.id}: event ${eventOf(o.id)}, version ${o.version}`, text: SAID[i], zones: [], at: {} })),
    { id: "again", title: "Add version 2 and parse the rejected ones", text: "The raw text was kept, so d5 can be read now. The text n/a is still not a number.", zones: [], at: {} },
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Deliveries" }] };
