// Monday 23 November: 30 events, one load still open at the close, three events after it, then a restate.
// Counts come from the PostgreSQL run (data/patterns/p31). Step 3 is the final count less the 3 events that
// both questions name. Step 5 keeps the shortcut's count: a restate writes neither stamp it compares.
import capture from "@/generated/patterns/p31.json";
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

export { capture };

const { by_id: byId, by_arrival: byArrival, day, added } = capture.late;
const [idList, clock] = [byId[0][1] as number, byArrival[0][1] as number];
const LATER = 3;
const atClose = day[0] - added;

export const EARLIER = atClose;

export type EventState = "not committed" | "not sent" | "late" | "published";

const moment = (phase: "close" | "after" | "repair", title: string, text: string, published: [number, number] | null, late: [number, number] | null, loader: EventState, later: EventState) => ({
  phase,
  title,
  text,
  published: published ? `${published[0]} events, revision ${published[1]}` : "not closed",
  byId: late ? String(late[0]) : "-",
  byArrival: late ? String(late[1]) : "-",
  loader,
  later,
});

export const MOMENTS = [
  moment("close", "A load is still open", `${atClose} events are in the table, and one more sits in a load that has not committed.`, null, null, "not committed", "not sent"),
  moment("close", "The day closes", `The close reads ${atClose} events and publishes exactly those, so nothing is late yet.`, [atClose, 1], [0, 0], "not committed", "not sent"),
  moment("after", "The open load commits", "The id list names the new event, but the arrival-time question misses it: its stamp is older than the close.", [atClose, 1], [idList - LATER, clock - LATER], "late", "not sent"),
  moment("after", "Three more arrive", `The id list now names ${idList} late events and the arrival-time question only ${clock}.`, [atClose, 1], [idList, clock], "late", "late"),
  moment("repair", "Restate the day", `The restate adds ${added} ids and raises the revision; the arrival-time question still reports ${clock}.`, [day[0], day[1]], [capture.late.late_after.length, clock], "published", "published"),
];

export const scene: Scene = {
  id: "skew-and-late-data-detection",
  name: "Which events missed Monday",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};

const base = sceneTrace(scene);
export const trace = {
  ...base,
  phases: [
    { id: "close", label: "The close" },
    { id: "after", label: "After the close" },
    { id: "repair", label: "The repair" },
  ],
  steps: base.steps.map((step, i) => ({ ...step, phase: MOMENTS[i].phase })) as typeof base.steps,
};
