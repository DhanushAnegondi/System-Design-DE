import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { Diff, State, Step, Trace } from "@/generated/trace";
import { applyDiff, firstStepOfPhase, initialState, primaryMove, scan, TraceIntegrityError } from "@/player/reduce";

const file = (path: string, op: "write" | "unreference" | "delete" = "write") =>
  ({ op, path, kind: "data", bytes: 10 }) as const;
const diff = (d: Partial<Diff>): Diff => ({ files: [], pointers: [], rows: [], ...d });
const step = (index: number, phase: string, d: Partial<Diff>): Step => ({
  id: `s${index}`, index, phase, title: "t", caption: "c", cards: ["a--b"], diff: diff(d),
});

function freeze<T>(value: T): T {
  if (value && typeof value === "object") Object.values(value).forEach(freeze);
  return Object.freeze(value);
}

// Hand-derived 4 step fixture. Each state in `byHand` is written out by hand, not computed.
const initial: State = { files: { old: file("old") }, pointers: { cur: "old" }, rows: {} };
const trace: Trace = freeze<Trace>({
  schema: "sdde.trace/1", id: "t", case: "orders", title: "t", engine: [],
  captured: { at: "", script: "", command: "", inputs: [], sha256: {} },
  phases: [{ id: "load", label: "Load" }, { id: "swap", label: "Swap" }, { id: "unused", label: "Unused" }],
  initial,
  steps: [
    step(0, "load", {
      files: [file("new")],
      rows: [
        { table: "orders", op: "insert", key: "1", after: { id: 1, status: "paid" } },
        { table: "orders", op: "insert", key: "2", after: { id: 2, status: "paid" } },
      ],
    }),
    step(1, "swap", { pointers: [{ name: "cur", from: "old", to: "new" }], files: [file("old", "unreference")] }),
    step(2, "swap", { rows: [{ table: "orders", op: "update", key: "2", before: { id: 2, status: "paid" }, after: { id: 2, status: "refunded" } }] }),
    step(3, "load", { files: [file("old", "delete")], rows: [{ table: "orders", op: "delete", key: "1", before: { id: 1, status: "paid" } }] }),
  ],
  final: { files: { old: file("old", "delete"), new: file("new") }, pointers: { cur: "new" }, rows: { orders: [{ id: 2, status: "refunded" }] } },
});

const both = [{ id: 1, status: "paid" }, { id: 2, status: "paid" }];
const updated = [{ id: 1, status: "paid" }, { id: 2, status: "refunded" }];
const dead = { old: file("old", "unreference"), new: file("new") };
const byHand: State[] = [
  { files: { old: file("old"), new: file("new") }, pointers: { cur: "old" }, rows: { orders: both } },
  { files: dead, pointers: { cur: "new" }, rows: { orders: both } },
  { files: dead, pointers: { cur: "new" }, rows: { orders: updated } },
  { files: { old: file("old", "delete"), new: file("new") }, pointers: { cur: "new" }, rows: { orders: [{ id: 2, status: "refunded" }] } },
];

describe("scan", () => {
  it("gives the state after each step, without mutating its frozen input", () => {
    const states = scan(trace);
    expect(states.map((s) => s.state)).toEqual(byHand);
    expect(states.map((s) => s.lastDiff)).toEqual(trace.steps.map((s) => s.diff));
    expect(initialState(trace)).toEqual({ state: initial, lastDiff: null });
  });

  it("folds initial and steps to final", () => {
    expect(scan(trace).at(-1)!.state).toEqual(trace.final);
  });

  it("folds the capture fixture to its final", () => {
    const path = join(process.cwd(), "tests/fixtures/capture/traces/concept-commit.json");
    const captured: Trace = JSON.parse(readFileSync(path, "utf8"));
    expect(scan(captured)).toHaveLength(3);
    expect(scan(captured).at(-1)!.state).toEqual(captured.final);
  });

  it("keeps untouched slices identical, so selectors do not re-render", () => {
    const [first, second, third] = scan(trace);
    expect(second.state.rows).toBe(first.state.rows);
    expect(third.state.files).toBe(second.state.files);
    expect(third.state.pointers).toBe(second.state.pointers);
  });
});

describe("applyDiff integrity", () => {
  const state = freeze<State>({ files: { a: file("a") }, pointers: { p: "a" }, rows: { t: [{ id: 1 }] } });

  it.each<[string, Partial<Diff>, string, string, string]>([
    ["unreference of a missing file", { files: [file("nope", "unreference")] }, "unreference", "nope", "files[0]"],
    ["delete of a missing file", { files: [file("a"), file("nope", "delete")] }, "delete", "nope", "files[1]"],
    ["delete of a prototype key", { files: [file("constructor", "delete")] }, "delete", "constructor", "files[0]"],
    ["pointer from mismatch", { pointers: [{ name: "p", from: "b", to: "c" }] }, "pointer", "p", "pointers[0].from"],
    ["pointer from null on a set pointer", { pointers: [{ name: "p", from: null, to: "c" }] }, "pointer", "p", "pointers[0].from"],
    ["pointer from a value on an unset pointer", { pointers: [{ name: "q", from: "a", to: "c" }] }, "pointer", "q", "pointers[0].from"],
    ["update of a missing row", { rows: [{ table: "t", op: "update", key: "9", before: { id: 9 }, after: { id: 9 } }] }, "update", "9", "rows[0]"],
    ["update matching only the key", { rows: [{ table: "t", op: "update", key: "1", before: { id: 1, x: 1 }, after: { id: 1 } }] }, "update", "1", "rows[0]"],
    ["delete without before", { rows: [{ table: "t", op: "delete", key: "1" }] }, "delete", "1", "rows[0]"],
    ["update without after", { rows: [{ table: "t", op: "update", key: "1", before: { id: 1 } }] }, "update", "1", "rows[0].after"],
    ["delete from a missing table", { rows: [{ table: "u", op: "delete", key: "1" }] }, "delete", "1", "rows[0]"],
    ["insert without a row", { rows: [{ table: "t", op: "insert", key: "2" }] }, "insert", "2", "rows[0].after"],
  ])("throws on %s", (_, broken, op, key, at) => {
    let error: unknown;
    try {
      applyDiff(state, diff(broken), 7);
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(TraceIntegrityError);
    expect(error).toMatchObject({ stepIndex: 7, op, key });
    expect((error as Error).message).toContain(`$.steps[7].diff.${at}: `);
  });
});

describe("applyDiff rows match the whole `before` object", () => {
  // As in the naive capture: one order_id on several rows, and order_id is not the first column.
  const paid = { amount: "1.00", order_id: 7, status: "paid" };
  const sent = { amount: "1.00", order_id: 7, status: "sent" };
  const state = freeze<State>({ files: {}, pointers: {}, rows: { t: [paid, sent, sent] } });
  const reordered = { status: "sent", order_id: 7, amount: "1.00" };
  const rows = (d: Diff["rows"][number]) => applyDiff(state, diff({ rows: [d] })).rows.t;

  it("deletes only the first equal row, whatever the key order", () => {
    expect(rows({ table: "t", op: "delete", key: "7", before: reordered })).toEqual([paid, sent]);
  });

  it("replaces the first equal row with `after` in place, dropping columns `after` lacks", () => {
    const after = { order_id: 7 };
    expect(rows({ table: "t", op: "update", key: "7", before: reordered, after })).toEqual([paid, after, sent]);
  });

  it("does not use `key` to match", () => {
    expect(rows({ table: "t", op: "delete", key: "nope", before: paid })).toEqual([sent, sent]);
  });
});

describe("primaryMove", () => {
  it.each<[Partial<Diff>, string]>([
    [{ files: [file("a")], pointers: [{ name: "p", from: null, to: "a" }] }, "swap"],
    [{ files: [file("a", "delete"), file("b")] }, "appear"],
    [{ files: [file("a", "unreference")] }, "unreference"],
    [{ files: [file("a", "delete")] }, "vanish"],
    [{ rows: [{ table: "t", op: "insert", key: "1" }] }, "fill"],
    [{}, "check"],
  ])("%o is %s", (d, move) => {
    expect(primaryMove(step(0, "load", d))).toBe(move);
  });
});

describe("firstStepOfPhase", () => {
  it("finds the first step of an open phase id, or null", () => {
    expect(firstStepOfPhase(trace, "load")).toBe(0);
    expect(firstStepOfPhase(trace, "swap")).toBe(1);
    expect(firstStepOfPhase(trace, "unused")).toBeNull();
    expect(firstStepOfPhase(trace, "nope")).toBeNull();
  });
});
