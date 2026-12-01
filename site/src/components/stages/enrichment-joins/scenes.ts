// One late ride (r2) through the three joins, from the simulation (scripts/capture_patterns.py p12).
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p12.json";

export { capture };

export const time = (at: string) => at.slice(11);
export const paidAt = (ride: string) => capture.payments.find((p) => p.ride === ride)?.at;

const one = <T extends { ride: string }>(list: T[], ride: string) => list.find((x) => x.ride === ride)!;
export const late = one(capture.rides, "r2");
export const asked = one(capture.static.left, "r2");
export const asOf = one(capture.temporal.left, "r2");
export const paid = time(paidAt("r2")!);

export type Slot = "static" | "temporal" | "payment";
export type Moment = { title: string; text: string; filled: Slot[]; moves?: Slot };

export const MOMENTS: Moment[] = [
  { title: "A ride with no price", text: `r2 ended at ${time(late.ended)} and is handled at ${time(late.handled)}. It has a zone and minutes, but no price.`, filled: [] },
  { title: "Static: ask the price now", text: `At ${time(late.handled)} the price is ${asked.cents_per_minute}, so the ride costs ${asked.cents} cents.`, filled: ["static"], moves: "static" },
  { title: "Temporal: ask as of the ride", text: `At ${time(late.ended)} the price was ${asOf.cents_per_minute}: ${asOf.cents} cents. Same ride, two answers, and only this one belongs to the ride's own time.`, filled: ["static", "temporal"], moves: "temporal" },
  { title: "Streaming: match the payment", text: `The payment at ${paid} comes within 10 minutes of the ride's end, both ends counted, so the two records join.`, filled: ["static", "temporal", "payment"], moves: "payment" },
];

export const scene: Scene = {
  id: "enrichment-joins",
  name: "One late ride",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...MOMENTS.map((m, i) => ({ id: `moment-${i + 1}`, title: m.title, text: m.text, zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "One late ride" }] };
