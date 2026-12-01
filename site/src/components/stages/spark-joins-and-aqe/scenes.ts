// Nine rides and six stations on three workers, joined three ways. An illustration drawn from
// content/claims/b8.md; nothing is run.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";

/** Each ride is shown by the station it started at. */
export const RIDE_SLICES = [["D", "B", "C"], ["A", "F", "D"], ["E", "A", "B"]];
export const STATION_SLICES = [["A", "B"], ["C", "D"], ["E", "F"]];
export const STATIONS = STATION_SLICES.flat();
export const RIDES = RIDE_SLICES.flatMap((slice, worker) => slice.map((station, slot) => ({ id: `${worker}${slot}`, station, worker, slot })));

/** After a shuffle by key: stations A and D are joined on worker 1, B and E on worker 2, C and F on worker 3. */
export const owner = (station: string) => STATIONS.indexOf(station) % 3;

/** Where each ride sits: 0 and 1 stay, 2 arrives by key, 3 is also sorted by key. */
export function ridePlaces(step: number) {
  if (step < 2) return RIDES.map(({ id, station, worker, slot }) => ({ id, station, worker, slot }));
  const moved = RIDES.map((r) => ({ ...r, worker: owner(r.station) }));
  if (step === 3) moved.sort((a, b) => a.station.localeCompare(b.station));
  return moved.map((r) => ({ id: r.id, station: r.station, worker: r.worker, slot: moved.filter((o) => o.worker === r.worker).indexOf(r) }));
}

/** Where the station rows sit. A broadcast gives every worker all six; a shuffle gives each its own keys. */
export function stationPlaces(step: number) {
  return STATIONS.flatMap((station, i) => {
    const home = Math.floor(i / 2);
    return [0, 1, 2].map((worker) => {
      if (step === 1) return { station, worker, slot: i, shown: true, copy: worker };
      const at = step === 0 ? home : owner(station);
      const slot = step === 0 ? i % 2 : STATIONS.filter((s) => owner(s) === at).indexOf(station);
      // Outside a broadcast there is one row per station; its other two marks wait hidden underneath.
      return { station, worker: at, slot, shown: worker === home, copy: worker };
    });
  });
}

export const HOW = ["nothing joined yet", "each ride looks up its station", "each ride looks up its station", "both sides read in key order"];

export const MOMENTS = [
  { phase: "broadcast", label: "Broadcast hash", title: "Broadcast: copy the small table", text: "Every worker gets all six stations. No ride moves, and each ride looks its station up." },
  { phase: "hash", label: "Shuffle hash", title: "Shuffle hash: both tables move by key", text: "Rides and stations travel so equal keys meet. One side becomes a lookup table, and nothing is sorted." },
  { phase: "merge", label: "Sort-merge", title: "Sort-merge: the same move, then sort", text: "Both sides are sorted by station, so a worker can walk them together from top to bottom." },
];

export const scene: Scene = {
  id: "spark-joins-and-aqe",
  name: "Three ways to join",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m) => ({ id: m.phase, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
const base = sceneTrace(scene);
// One phase for each step, so the phase list names the three ways. There are always three, hence the cast.
export const trace: Trace = {
  ...base,
  phases: MOMENTS.map((m) => ({ id: m.phase, label: m.label })) as Trace["phases"],
  steps: base.steps.map((s, i) => ({ ...s, phase: MOMENTS[i].phase })) as Trace["steps"],
};
