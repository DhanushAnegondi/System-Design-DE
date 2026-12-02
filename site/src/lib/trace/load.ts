import "server-only";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Row, State, Trace } from "@/generated/trace";
import { applyDiff, canonicalRow } from "../../player/reduce";
import { loadCards } from "../sources/load";
import { loadListed, readManifest } from "./manifest";
import { traceParser } from "./schema";

export const GENERATED = join(process.cwd(), "src", "generated");

// The first place two JSON values differ (same path form as schema.ts), or null.
function firstDifference(a: unknown, b: unknown, path: string): string | null {
  if (a === b) return null;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return path;
  const [left, right] = [a as Record<string, unknown>, b as Record<string, unknown>];
  for (const key of new Set([...Object.keys(left), ...Object.keys(right)])) {
    const at = /^\d+$/.test(key) ? `${path}[${key}]` : /^[A-Za-z_]\w*$/.test(key) ? `${path}.${key}` : `${path}['${key}']`;
    if (!Object.hasOwn(left, key) || !Object.hasOwn(right, key)) return at;
    const found = firstDifference(left[key], right[key], at);
    if (found) return found;
  }
  return null;
}

// 07 section 4 compares rows sorted by (order_id, sorted-key JSON), and final leaves out a table with no rows.
// Both sides are sorted here, so Python and JavaScript string escaping cannot disagree about the order.
function comparable(state: State): State {
  const order = (row: Row) => `${row.order_id}\t${canonicalRow(row)}`;
  const tables = Object.entries(state.rows).map(
    ([table, rows]) => [table, rows.toSorted((a, b) => (order(a) < order(b) ? -1 : order(a) > order(b) ? 1 : 0))] as const,
  );
  return { ...state, rows: Object.fromEntries(tables) };
}

// fold(initial, steps) == final; applyDiff throws on a diff the state cannot take.
function checkFold(trace: Trace): Trace {
  const folded = trace.steps.reduce((state, step, i) => applyDiff(state, step.diff, i), trace.initial);
  const filled = Object.fromEntries(Object.entries(folded.rows).filter(([, rows]) => rows.length));
  const at = firstDifference(comparable({ ...folded, rows: filled }), comparable(trace.final), "$.final");
  if (at) throw new Error(`${at}: differs from fold(initial, steps)`);
  return trace;
}

/** All traces of a data folder (manifest.json, cards.json, traces/*.json). Any bad file throws. */
export function loadTraces(dir = GENERATED, schemaPath = join(dir, "trace.schema.json")): Trace[] {
  const listed = Object.keys(readManifest(dir)).filter((name) => name.startsWith("traces/"));
  const onDisk = existsSync(join(dir, "traces"))
    ? readdirSync(join(dir, "traces"))
        .filter((file) => file.endsWith(".json"))
        .map((file) => `traces/${file}`)
    : [];
  // Union, so a listed file that is missing and a file nobody listed both fail.
  const names = [...new Set([...listed, ...onDisk])].sort();
  if (!names.length) throw new Error(`no traces in ${dir}`);
  const parse = traceParser(schemaPath, new Set(loadCards(dir).map((card) => card.id)));
  return names.map((name) => loadListed(dir, name, (data) => checkFold(parse(data))));
}
