// The P16 capture (scripts/capture_patterns.py p16). The walkthrough steps its labelled simulation: two senders,
// four requests, the first send of b1#1 failing.
import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import capture from "@/generated/patterns/p16.json";

export { capture };

export type Event = [bike: string, seq: number, status: string];
export const name = (e: readonly unknown[]) => `${e[0]}#${e[1]}`;
export const names = (events: unknown) => (events as Event[]).map(name).join(", ");

const { simulation } = capture;
export type Sender = "naive" | "one_per_key";

/** What request `at` carries, whether its failing record is in it, and b1's events stored after it. */
export function sent(sender: Sender, at: number) {
  const requests = simulation[sender].requests as unknown as Event[][];
  const lost = name(simulation.fails_first);
  // b1#1 fails once, in the first request only.
  const stored = requests.slice(0, at + 1).flatMap((request, i) => request.filter((e) => i > 0 || name(e) !== lost));
  return {
    records: (requests[at] ?? []).map((e) => ({ name: name(e), failed: at === 0 && name(e) === lost })),
    b1: at < 0 ? [] : stored.filter((e) => e[0] === "b1"),
  };
}

export const scene: Scene = {
  id: "ordered-delivery",
  name: "Four requests",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...[1, 2, 3, 4].map((n) => ({ id: `request-${n}`, title: `Request ${n}`, text: n === 1 ? "b1#1 fails. Every later send succeeds." : "The sender sends what it may send next.", zones: [], at: {} })),
  ],
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Sending" }] };
