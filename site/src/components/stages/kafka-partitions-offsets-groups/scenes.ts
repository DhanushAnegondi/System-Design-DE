// What the drawing shows at each step, folded from the events of one real run (scripts/capture_kafka.py), and
// when each change happens. The capture's own test holds committed offsets and lag to the broker's rows.
import { TIMING } from "@/components/proto/thread/geometry";
import capture from "@/generated/kafka/kafka-partitions-offsets-groups.json";
import captured from "@/generated/traces/kafka-group.json";
import type { Trace } from "@/player/types";

export type Member = "a" | "b";
/** "done" processed, "again" a second time, "read" not yet processed, "lost" never processed by this group. */
export type Got = { order: string; tag: "done" | "again" | "read" | "lost" };
/** `position` is the next offset to read, derived from the captured reads; the client was not sampled. */
export type State = {
  group: string;
  logged: number; // orders that have landed in the logs, in send order
  owner: (Member | null)[];
  position: (number | null)[];
  committed: (number | null)[];
  lag: (number | null)[];
  read: string[];
  lost: string[];
  got: Record<Member, Got | null>;
  dead?: Member;
};
/** One record on a thread, leaving `at` ms into the step. */
export type Item = { order: string; partition: number; feed: boolean; at: number };
/** A step: `start` is drawn first, each cue replaces it at its time, `state` is where it rests. */
export type Frame = {
  id: string;
  start: State;
  cues: { at: number; state: State }[];
  state: State;
  items: Item[];
  ms: number;
  /** A new run begins here: threads jump instead of bending back. */
  reset?: boolean;
};

export const PARTS = [0, 1, 2];
export const MEMBERS: Member[] = ["a", "b"];
export const orders = capture.orders;
export const trace = captured as unknown as Trace;
/** A process or a commit on a thread's owner, and the committed marker's move. */
const WORK = 260;
export const MARKER = 520;

type Run = keyof typeof capture.runs;
type Event = (typeof capture.runs)[Run]["events"][number];
const orderOf = (e: Event) => ("order_id" in e ? e.order_id : undefined);

/** The state after `events` of a run. */
function stateOf(name: Run, events: Event[], assigned = true): State {
  const run = capture.runs[name];
  const killed = events.some((e) => e.op === "kill");
  const owners: Partial<Record<Member, number[]>> = assigned ? run.assignments[killed ? "after" : "before"] : {};
  const owner = PARTS.map((p) => MEMBERS.find((m) => owners[m]?.includes(p)) ?? null);
  const committed = PARTS.map((p) => events.findLast((e) => e.op === "commit" && e.partition === p)?.offset ?? null);
  const got: State["got"] = { a: null, b: null };
  const read = new Set<string>();
  const done = new Set<string>();
  const lost: string[] = [];
  for (const e of events) {
    const order = orderOf(e);
    const member = e.member as Member;
    if (e.op === "read" && order) {
      read.add(order);
      got[member] = { order, tag: "read" };
    }
    if (e.op === "process" && order) {
      got[member] = { order, tag: done.has(order) ? "again" : "done" };
      done.add(order);
    }
    if (e.op === "kill" && got[member]?.tag === "read") {
      lost.push(got[member].order);
      got[member] = { order: got[member].order, tag: "lost" };
    }
  }
  return {
    group: run.group,
    logged: orders.length,
    owner,
    // After the owner's last read record; a new owner starts at the committed offset (earliest when none).
    position: PARTS.map((p) => {
      if (!owner[p]) return null;
      const last = events.findLast((e) => e.op === "read" && e.partition === p && e.member === owner[p]);
      return last ? last.offset + 1 : (committed[p] ?? 0);
    }),
    committed,
    lag: PARTS.map((p) => (committed[p] === null ? null : run.broker.end[p].log_end - committed[p])),
    read: [...read],
    lost,
    got,
    dead: killed ? "a" : undefined,
  };
}

const after = "process_then_commit";
const first = "commit_then_process";
const of = (name: Run, step: string, keep: (e: Event) => boolean = () => true) =>
  capture.runs[name].events.filter((e) => e.step === step && keep(e));

const still = (id: string, state: State): Frame => ({ id, start: state, cues: [], state, items: [], ms: 0 });

/** A step that adds `now` to the events already applied: records travel one after another, then work. */
function play(id: string, name: Run, before: Event[], now: Event[], more: Partial<Frame> = {}): Frame {
  const items: Item[] = [];
  let t = 0;
  const cues = now.map((e, i) => {
    const order = orderOf(e);
    if (e.op === "read" && order) {
      items.push({ order, partition: e.partition, feed: false, at: t });
      t += TIMING.travel;
    } else if (e.op !== "kill") t += WORK;
    return { at: t, state: stateOf(name, [...before, ...now.slice(0, i + 1)]) };
  });
  const replug = now.some((e) => e.op === "kill") ? TIMING.replug + TIMING.lag : 0;
  const ms = Math.max(replug, t + (now.at(-1)?.op === "commit" ? MARKER : 0));
  return { id, start: stateOf(name, before), cues, state: cues.at(-1)!.state, items, ms, ...more };
}

const unsent: State = { ...stateOf(after, [], false), logged: 0 };
const produce: Frame = {
  id: "append",
  start: unsent,
  cues: orders.map((_, i) => ({ at: i * TIMING.pitch + TIMING.travel, state: { ...unsent, logged: i + 1 } })),
  state: stateOf(after, [], false),
  items: orders.map((o, i) => ({ order: o.order_id, partition: o.partition, feed: true, at: i * TIMING.pitch })),
  ms: (orders.length - 1) * TIMING.pitch + TIMING.travel,
};

const read = of(after, "read");
const commit = of(after, "commit");
const rebalance = of(after, "rebalance");
const replay = of(after, "replay");
/** The order the crash happens around. */
export const pending = orderOf(commit.find((e) => e.op === "process")!)!;

// The second run captured its crash as one step: split it where A saves, where A dies and where B works.
const crash = [...of(first, "read"), ...of(first, "commit")];
const saving = of(first, "loss", (e) => e.member === "a" && e.op !== "kill");
const dying = of(first, "loss", (e) => e.op === "kill");
const working = of(first, "loss", (e) => e.member === "b");

export const frames: Frame[] = [
  still("ready", unsent),
  produce,
  still("assign", stateOf(after, [])),
  play("read", after, [], read),
  play("commit", after, read, commit),
  play("rebalance", after, [...read, ...commit], rebalance),
  play("replay", after, [...read, ...commit, ...rebalance], replay),
  play("drain", after, [...read, ...commit, ...rebalance, ...replay], of(after, "drain")),
  play("loss", first, crash, saving, { reset: true }),
  play("takeover", first, [...crash, ...saving], dying),
  play("skip", first, [...crash, ...saving, ...dying], working),
  play("drain-first", first, [...crash, ...of(first, "loss")], of(first, "drain")),
];

/** Movement time of the steps that move, for the player's rest on each. */
export const stepMs: Record<string, number> = Object.fromEntries(frames.filter((f) => f.ms).map((f) => [f.id, f.ms]));

/** The captured events each step adds, in the order they were logged. */
export const stepEvents: Record<string, Event[]> = {
  read,
  commit,
  rebalance,
  replay,
  drain: of(after, "drain"),
  loss: saving,
  takeover: dying,
  skip: working,
  "drain-first": of(first, "drain"),
};

/** What each captured run processed, counted from its events. */
export const outcomes = ([["process, then commit", after], ["commit, then process", first]] as const).map(([run, name]) => {
  const { events, broker } = capture.runs[name];
  const done = events.filter((e) => e.op === "process").map(orderOf);
  const named = (keep: (id: string) => boolean) => orders.map((o) => o.order_id).filter(keep).join(", ") || "none";
  return {
    run,
    processed: done.length,
    distinct: new Set(done).size,
    ends: broker.end.map((row) => row.log_end).join(", "),
    lag: broker.end.map((row) => row.lag).join(", "),
    twice: named((id) => done.indexOf(id) !== done.lastIndexOf(id)),
    never: named((id) => !done.includes(id)),
  };
});
