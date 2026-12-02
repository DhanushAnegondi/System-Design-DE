// The walkthrough's four steps over the simulated runs (scripts/simulate_streams.py). Nothing ran on Snowflake.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";

const frame = (id: string, title: string, text: string): Frame => ({ id, title, text, zones: [], at: {} });

// The first frame is the state before the first step; the player shows the others as steps.
const frames: Frame[] = [
  frame("before", "A new stream", "Three orders exist."),
  frame("run1", "Run 1 at 09:00", "We call the procedure by hand. It reads three insert records, writes both tables, and the bookmark moves."),
  frame("app", "The app keeps working", "Orders change, and one is added and removed again. Nobody has called the procedure since."),
  frame("ask", "Ask the stream", "A SELECT shows the net difference: four records. Looking does not move the bookmark."),
  frame("run2", "Run 2 at 09:20", "We call it again. The procedure applies the records in one transaction, then the bookmark moves."),
];

export const scene: Scene = {
  id: "change-data-capture",
  name: "A stream and its task",
  note: "",
  items: [],
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Two task runs" }] };

/** How long a step's rows take to fade in (stage.css). */
export const stepMs: Record<string, number> = Object.fromEntries(frames.slice(1).map((f) => [f.id, 700]));
