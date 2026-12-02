// One station move as four steps: the batch arrives, MERGE closes, INSERT adds, rides look up their version.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

const frame = (id: string, title: string, text: string): Frame => ({ id, title, text, zones: [], at: {} });

// The first frame is the state before the first step; the player shows the others as steps.
const frames: Frame[] = [
  frame("before", "One version", "Station S1 is in Harbor."),
  frame("arrives", "The change arrives", "A batch says station S1 is in Old Town from 07-10. Nothing is written yet."),
  frame("close", "MERGE closes the old version", "The Harbor row gets an end date. Other sessions cannot see this yet."),
  frame("insert", "INSERT adds the new version", "The Old Town row starts where the Harbor row ends, and one commit shows both."),
  frame("lookup", "Rides look up their version", "Each ride takes the zone that was valid at its start time."),
];

export const scene: Scene = {
  id: "dimension-history",
  name: "A station moves zone",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "The move" }] };
