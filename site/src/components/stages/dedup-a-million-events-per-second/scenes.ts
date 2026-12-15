import { sceneTrace, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import type { Trace } from "@/player/types";
import { capture, count } from "./rules";

const phases = [
  { id: "membership", label: "Membership" },
  { id: "expiry", label: "Expiry and repair" },
];

const examples = capture.examples;
const observations = [
  { title: "Retry", text: "The producer retries a recorded ID one second later.", example: examples.retry, phase: "membership", sink: "The original row already exists." },
  { title: "Bloom false positive", text: "A new ID happens to match bits already set.", example: examples.false_positive, phase: "membership", sink: "Exact state forwards the new row. Dropping it requires raw replay to recover." },
  { title: "Hour boundary", text: "A short retry crosses the hourly filter reset.", example: examples.boundary, phase: "expiry", sink: "A keyed write would also decline this repeat." },
  { title: "TTL expiry", text: "A retry arrives after its exact entry has expired.", example: examples.expired, phase: "expiry", sink: "The keyed write finds the original row and skips the repeat." },
] as const;

export const boxes = [
  { id: "delivery", title: "Incoming ID" },
  { id: "exact", title: "Exact 1 hour TTL" },
  { id: "bloom", title: "Hourly Bloom filter" },
  { id: "sink", title: "Durable sink" },
] as const;

export const frames = [
  { delivery: "Waiting for a delivery", exact: "—", bloom: "—", sink: "—" },
  ...observations.map(({ example, sink }) => ({
    delivery: `ID ${count(example.event_id)} at ${count(example.second)} s · ${example.age ? `retry after ${count(example.age)} s` : "first delivery"}`,
    exact: example.exact_accepts ? "Forward the event" : "Suppress the repeat",
    bloom: example.bloom_accepts ? "Forward the event" : example.age ? "Suppress the repeat" : "Drop a new event",
    sink,
  })),
];

const scene: Scene = {
  id: "dedup-a-million-events-per-second",
  name: "Four event deliveries",
  note: "",
  items: [],
  frames: [
    { id: "ready", title: "", text: "", zones: [], at: {} },
    ...observations.map(({ title, text }, i) => ({ id: `s${i + 1}`, title, text, zones: [], at: {} })),
  ],
};
const base = sceneTrace(scene);
export const trace: Trace = {
  ...base,
  phases: phases as unknown as Trace["phases"],
  steps: base.steps.map((step, i) => ({ ...step, phase: observations[i].phase })) as Trace["steps"],
};
