// Pure: no React, no DOM, no timers. lib/trace/load.ts runs it under plain Node, so imports here stay type-only.
import type { Row } from "@/generated/trace";
import type { Diff, Move, SimState, State, Step, StepIndex, Trace } from "./types";

export class TraceIntegrityError extends Error {
  // Declared fields, not parameter properties: Node's type stripping cannot run those.
  readonly stepIndex: number;
  readonly op: string;
  readonly key: string;

  constructor(stepIndex: number, op: string, key: string, at: string, why: string) {
    super(`$.steps[${stepIndex}].diff.${at}: ${why}`);
    this.name = "TraceIntegrityError";
    this.stepIndex = stepIndex;
    this.op = op;
    this.key = key;
  }
}

function unreachable(value: never): never {
  throw new Error(`unknown op ${String(value)}`);
}

/** One text per row whatever its key order; a row is flat, so the sorted key list is the whole replacer. */
export function canonicalRow(row: Row): string {
  return JSON.stringify(row, Object.keys(row).sort());
}

/** The state after one diff. Slices the diff does not touch keep their identity. */
export function applyDiff(state: State, d: Diff, stepIndex = -1): State {
  const files = d.files.length ? { ...state.files } : state.files;
  const pointers = d.pointers.length ? { ...state.pointers } : state.pointers;
  const rows = d.rows.length ? { ...state.rows } : state.rows;

  d.files.forEach((change, i) => {
    const { op, path } = change;
    if (op !== "write" && !Object.hasOwn(files, path)) {
      throw new TraceIntegrityError(stepIndex, op, path, `files[${i}]`, `${op} of '${path}', which is not in state`);
    }
    switch (op) {
      case "write":
      case "unreference":
      case "delete": // the entry stays, so the site can draw it dashed; its op says it is gone
        files[path] = change;
        break;
      default:
        unreachable(op);
    }
  });

  d.pointers.forEach(({ name, from, to }, i) => {
    const current = Object.hasOwn(pointers, name) ? pointers[name] : null;
    if (current !== from) {
      const why = `'${from}' is not the current value '${current}'`;
      throw new TraceIntegrityError(stepIndex, "pointer", name, `pointers[${i}].from`, why);
    }
    pointers[name] = to;
  });

  // 07 section 4: a row is found by its whole `before` object; `key` only labels the change.
  d.rows.forEach(({ table, op, key, before, after }, i) => {
    const fail = (at: string, why: string) => new TraceIntegrityError(stepIndex, op, key, at, why);
    const list = rows[table] ?? [];
    const matching = () => {
      const wanted = before && canonicalRow(before);
      const at = list.findIndex((row) => canonicalRow(row) === wanted);
      if (at < 0) throw fail(`rows[${i}]`, `${op} of row '${key}', whose 'before' is not in '${table}'`);
      return at;
    };
    const next = () => {
      if (!after) throw fail(`rows[${i}].after`, `${op} without a row`);
      return after;
    };
    switch (op) {
      case "insert":
        rows[table] = [...list, next()];
        break;
      case "update":
        rows[table] = list.with(matching(), next());
        break;
      case "delete": {
        const found = matching();
        rows[table] = list.filter((_, at) => at !== found);
        break;
      }
      default:
        unreachable(op);
    }
  });

  return { files, pointers, rows };
}

export function applyStep(s: SimState, step: Step): SimState {
  return { state: applyDiff(s.state, step.diff, step.index), lastDiff: step.diff };
}

export function initialState(trace: Trace): SimState {
  return { state: trace.initial, lastDiff: null };
}

/** states[i] is the state after step i. */
export function scan(trace: Trace): readonly SimState[] {
  let current = initialState(trace);
  return trace.steps.map((step) => (current = applyStep(current, step)));
}

export function primaryMove({ diff }: Step): Move {
  if (diff.pointers.length) return "swap";
  if (diff.files.some((f) => f.op === "write")) return "appear";
  if (diff.files.some((f) => f.op === "unreference")) return "unreference";
  if (diff.files.length) return "vanish";
  return diff.rows.length ? "fill" : "check";
}

export function clampStep(n: number, total: number): StepIndex {
  return Math.min(Math.max(Math.trunc(n), 0), total - 1) as StepIndex;
}

/** What a phase control seeks to. Phase ids are open strings, defined per trace. */
export function firstStepOfPhase(trace: Trace, phaseId: string): StepIndex | null {
  const at = trace.steps.findIndex((step) => step.phase === phaseId);
  return at < 0 ? null : clampStep(at, trace.steps.length);
}
