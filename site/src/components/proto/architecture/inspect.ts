// Q-06: what the C11 card says for one architecture node or edge at one player step. Pure.
// Card table: docs/plan/08-template-and-topics.md section 2. A value the trace does not hold is left out.
import type {
  InspectBody,
  InspectContent,
} from "@/components/proto/cards/inspect-card";
import { itemTitle } from "@/components/proto/iceberg/iceberg-block/cards";
import {
  type BlockItem,
  tableName,
  type Views,
} from "@/components/proto/iceberg/iceberg-block/model";
import type {
  ArchitectureData,
  ArchitectureEdge,
  ArchitectureNode,
} from "@/diagrams/architecture/types";
import type { State, Step, Trace } from "@/player/types";

/** The player at one step (index -1 is before the first). `concept` is commitSteps of the concept page's trace. */
export type InspectAt = {
  trace: Trace;
  index: number;
  state: State;
  concept?: Record<string, number>;
};
export type ArchitectureCard = InspectContent & {
  cite: string;
  link?: { label: string; href: string };
};

type Part = { body: InspectBody[]; link?: ArchitectureCard["link"] };

/** The concept page step that made each snapshot current, keyed `<pointer name>:<snapshot id>`. */
export const commitSteps = (trace: Trace): Record<string, number> =>
  Object.fromEntries(
    trace.steps.flatMap((step, i) =>
      step.diff.pointers.map((p) => [`${p.name}:${p.to}`, i]),
    ),
  );

/** What the step did to the table, from its captured diff and checks; null for a step that does not write it. */
export function tableWrite(steps: Step[], index: number): string | null {
  const step = steps[index];
  if (!step) return null;
  const wrote = step.diff.files.some(
    (f) => f.kind === "data" && f.op === "write",
  );
  // A step that only writes files changes rows with the next step, its commit.
  const rows =
    step.diff.rows.length || !wrote
      ? step.diff.rows
      : (steps[index + 1]?.diff.rows ?? []);
  // A rows_total check marks a load: one that changed no file and no row skipped its write.
  if (!rows.length)
    return !step.diff.files.length &&
      step.checks?.some((c) => c.name === "rows_total")
      ? "skip write"
      : null;
  // shortcut: the traces hold no operation name. The idempotent backfill's overwrite keeps every row (excluded
  // ones marked), so it changes rows without deleting any; the naive backfill only appends.
  const overwrite =
    rows.some((r) => r.op === "delete") ||
    (step.phase === "backfill" && rows.some((r) => r.op === "update"));
  if (overwrite) return "overwrite day";
  return rows.some((r) => r.op === "update") ? "upsert" : "append";
}

const kv = (entries: [string, string][]): InspectBody[] =>
  entries.length ? [{ kind: "kv", entries }] : [];
const asItem = (kind: BlockItem["kind"] | "extract", path: string) =>
  ({ kind, path, state: "normal" }) as BlockItem;

function staging({ trace, index, state }: InspectAt): Part {
  const file = Object.values(state.files)
    .filter((f) => f.kind === "extract")
    .at(-1);
  // The backfill reads no extract file, so the last one on disk would read as its input.
  if (!file || trace.steps[index]?.phase === "backfill") return { body: [] };
  return {
    body: kv([
      ["file", itemTitle(asItem("extract", file.path), tableName(trace))],
      ["rows", String(file.records)],
      ["bytes", String(file.bytes)],
    ]),
  };
}

// The card shows only the lines of the extract file that define the window, with their common indent removed.
function windowLines(sql: string) {
  const lines = sql
    .split(/\r?\n/)
    .filter((line) => /^\s*where$|current_setting\('sdde\.window_/.test(line));
  const indent = Math.min(...lines.map((line) => line.search(/\S/)));
  return lines.map((line) => line.slice(indent)).join("\n");
}

function tableFormat(
  node: ArchitectureNode,
  { trace, state, concept }: InspectAt,
): Part {
  const table = tableName(trace);
  const snapshot = state.pointers[`main:${table}`];
  const rows = state.rows[table] ?? [];
  // Side by side: more rows than orders means an order is stored twice.
  const body: InspectBody[] = [
    {
      kind: "kv",
      inline: true,
      entries: [
        ["rows", String(rows.length)],
        ["orders", String(new Set(rows.map((row) => row.order_id)).size)],
      ],
    },
  ];

  // None for a table the concept page does not show.
  const at = snapshot ? concept?.[`main:${table}:${snapshot}`] : undefined;
  // "cp" is the concept page's player id (components/page/lesson.tsx).
  const link =
    node.concept && at !== undefined
      ? {
          label: "see inside at this commit",
          href: `/concepts/${node.concept}#cp=${at}`,
        }
      : undefined;
  return { body, link };
}

function nodePart(node: ArchitectureNode, at: InspectAt, views: Views): Part {
  if (node.id === "postgres")
    return {
      body: kv(
        node.tables.map((t): [string, string] => ["table", t]).slice(0, 4),
      ),
    };
  if (node.id === "staging") return staging(at);
  if (node.id === "iceberg") return tableFormat(node, at);
  const path =
    node.id === "extract" ? at.trace.steps[at.index]?.sql?.path : undefined;
  const code = path ? views[path] : undefined;
  return {
    body:
      typeof code === "string"
        ? [
            {
              kind: "sql",
              code: windowLines(code),
              wrap: true,
              details: "Show SQL",
            },
          ]
        : [],
  };
}

function rowsMoved(
  edge: ArchitectureEdge,
  step: Step | undefined,
): [string, string][] {
  if (!step) return [];
  if (edge.id === "postgres-to-extract" || edge.id === "extract-to-staging") {
    const extract = step.diff.files.find((f) => f.kind === "extract");
    return extract ? [["rows moved", String(extract.records)]] : [];
  }
  // A rows_total check marks a step that loaded the table, so zero changed rows is a captured fact there.
  if (
    edge.id === "merge-to-iceberg" &&
    step.checks?.some((c) => c.name === "rows_total")
  )
    return [["rows changed", String(step.diff.rows.length)]];
  return [];
}

export function inspectContent(
  data: ArchitectureData,
  target: ArchitectureNode | ArchitectureEdge,
  at: InspectAt,
  views: Views,
): ArchitectureCard {
  const docs = target.evidence === "docs";
  const base = { cite: target.cards[0] };

  if ("from" in target) {
    const label = (id: string) =>
      data.nodes.find((n) => n.id === id)?.label ?? id;
    const from = label(target.from);
    const to = label(target.to);
    const rows = docs ? [] : rowsMoved(target, at.trace.steps[at.index]);
    return {
      ...base,
      title: `${from} to ${to}`,
      body: kv([["from", from], ["to", to], ...rows]),
      trailer: target.moves,
    };
  }

  const part = docs ? { body: [] } : nodePart(target, at, views);
  return { ...base, ...part, title: target.label, trailer: target.role };
}
