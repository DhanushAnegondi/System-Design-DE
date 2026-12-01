// A flow drawn from the cited Kafka Connect and Airflow cards. Nothing here was run; the keyed table is this
// page's own design, said so on the page. The records are records.json (scripts/generate_errors_example.py):
// generated orders with one planted defect. A capture can write the same shape, planted record second.
import { sceneTrace, type Frame, type Scene } from "@/components/stages/iceberg-partition-evolution/scenes";
import data from "./records.json";

export type Rec = string;
export const planted = data.planted;
export const RECORDS: Rec[] = data.orders.map((o) => o.order_id);
export const [GOOD, BAD, SLOW, NEXT] = RECORDS;
export const order = (id: Rec) => data.orders.find((o) => o.order_id === id)!;

/** Where records are. `fixed` is the corrected copy beside the dead-lettered original; `sink` is the rows in order. */
export type State = { source: Rec[]; step?: Rec; dlq?: Rec; fixed?: Rec; sink: Rec[]; task: "running" | "stopped" | "waiting" };
/** `from` replaces the previous step's state as the start of this step's motion; `again` is a second delivery. */
export type ErrorFrame = Frame & { state: State; from?: State; again?: Rec; card?: string };

const zones = [
  { id: "source", label: "orders topic", source: true },
  { id: "step", label: "convert and transform" },
  { id: "dlq", label: "dead letter topic" },
  { id: "sink", label: "orders table" },
];
const frame = (id: string, title: string, text: string, state: State, group: string, more: Partial<ErrorFrame> = {}): ErrorFrame => ({ id, title, text, zones, at: {}, state, group, ...more });

const held = { dlq: BAD, fixed: BAD } as const;
const loaded = [GOOD, SLOW, NEXT];
const replayed: State = { source: [], ...held, sink: [...loaded, BAD], task: "running" };

const frames: ErrorFrame[] = [
  frame("ready", "Four orders wait", "A connector reads orders, converts each one and writes it to a table. One order has a planted defect in its amount.", { source: [...RECORDS], sink: [], task: "running" }, `planted defect: ${BAD} amount is ${planted.value}`),
  frame("pass", "A good record passes", "The first order is converted and written to the table.", { source: [BAD, SLOW, NEXT], sink: [GOOD], task: "running" }, "source, step, sink"),
  frame("stop", "This task stops", "One task reads one partition. This example's transform raises a non-retriable validation error for abc; error type, not value, decides retry. Tolerance none: the task fails and orders wait.", { source: [SLOW, NEXT], step: BAD, sink: [GOOD], task: "stopped" }, "errors.tolerance = none", { card: "kafka--connect-errors-tolerance" }),
  frame("aside", "Alternate configuration", "Alternate configuration. Same input, task restarted with tolerance all, a dead letter queue and context headers enabled. The rejected record goes to the dead letter topic.", { source: [SLOW, NEXT], dlq: BAD, sink: [GOOD], task: "running" }, "alternate run: tolerance all, DLQ, headers", { card: "kafka--connect-dead-letter-queue-topic" }),
  frame("wait", "A passing failure", "The transform calls a service for the next order, the call times out and the transform throws RetriableException. With a retry window, the task waits and tries again.", { source: [NEXT], step: SLOW, dlq: BAD, sink: [GOOD], task: "waiting" }, "errors.retry.timeout above 0", { card: "kafka--connect-retry-retriable-only" }),
  frame("retry", "The retry succeeds", "The same operation works within the retry window. That order and the one behind it reach the table.", { source: [], dlq: BAD, sink: loaded, task: "running" }, "good records keep flowing", { card: "kafka--connect-errors-retry-timeout" }),
  frame("fix", "Fix the dead record", "A repair job you write reads the queued record, finds the cause in its context and makes a copy with the right amount.", { source: [], ...held, sink: loaded, task: "running" }, "fix the cause before the replay", { card: "kafka--connect-dlq-context-headers" }),
  frame("replay", "Replay it", "The repair job sends the corrected order back to the input. It passes the same step and lands after orders that arrived later.", replayed, "4 distinct orders, 4 rows"),
  frame("duplicate", "Replay again, plain insert", "The replay job is run a second time. A write that only appends adds the same order again.", { ...replayed, sink: [...replayed.sink, BAD] }, "no key: 4 distinct orders, 5 rows", { again: BAD }),
  frame("keyed", "Replay again, keyed write", "A separate run. The table is reset to 4 rows and now written by upsert on order id. The second delivery lands on the row already there.", replayed, "table reset, upsert: 4 distinct orders, 4 rows", { from: replayed, again: BAD, card: "airflow--task-idempotent-rerun" }),
];

export const scene: Scene & { frames: ErrorFrame[] } = {
  id: "errors-replay",
  name: "Errors and replay",
  note: "Generated orders with one planted defect. Behaviour follows the cited docs; nothing was run.",
  items: RECORDS.map((id) => ({ id })),
  frames,
};
export const trace = { ...sceneTrace(scene), phases: [{ id: "layout", label: "Records" }] };
