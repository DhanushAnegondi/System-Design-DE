import { BoardDeck } from "@/components/boards";
import { loadViews } from "@/components/page/concept-data";
import type { TopicParts } from "@/components/page/topic-page";
import { CodeBlock } from "@/components/proto/cards/code-block";
import { DeltaBlock } from "@/components/proto/delta/delta-block";
import { type LogAction, versionWritten } from "@/components/proto/delta/delta-block/model";
import { TableCard } from "@/components/proto/tables/table-card";
import { productionEntry } from "@/components/preview/production-entry";
import { blockViews } from "@/lib/trace/client";
import { loadTraces } from "@/lib/trace/load";
import type { Trace } from "@/player/types";
import { deltaBoards } from "./boards";

const TRACE = "delta-transaction-log";

const columns = (names: string[], numbers: string[], labels: Record<string, string> = {}) =>
  names.map((key) => ({
    key,
    label: labels[key] ?? key,
    kind: numbers.includes(key) ? ("number" as const) : ("text" as const),
    align: numbers.includes(key) ? ("right" as const) : ("left" as const),
  }));

/** The add and remove of one captured commit, a few fields each, one JSON line per action as in the file. */
function logLines(trace: Trace, views: Record<string, unknown>) {
  const log = trace.steps.find((s) => s.id === "load-0002")!.diff.files.find((f) => f.kind === "metadata")!;
  const code = (views[log.view!] as LogAction[])
    .flatMap((action) => {
      const [kind, file] = action.add ? ["add", action.add] : ["remove", action.remove];
      if (!file) return [];
      const { path, size, dataChange } = file;
      return [JSON.stringify({ [kind]: { path, size, dataChange } })];
    })
    .join("\n");
  return function LogLines() {
    return (
      <div className="mt-4">
        <CodeBlock lang="json" code={code} caption="v2 · two of three actions, selected fields" wrap />
      </div>
    );
  };
}

function commitsTable(trace: Trace) {
  const rows = trace.steps.flatMap((step) => {
    const version = versionWritten(step);
    if (version === null) return [];
    const records = (op: string) => step.diff.files.find((f) => f.kind === "data" && f.op === op)?.records ?? "-";
    return [{ key: step.id, version, step: step.id, added: records("write"), removed: records("unreference") }];
  });
  return function Commits() {
    return (
      <div className="mt-4">
        <TableCard
          caption="Rows in the file each version adds and removes"
          columns={columns(["step", "version", "added", "removed"], ["version", "added", "removed"], {
            added: "rows in new file",
            removed: "rows in removed file",
          })}
          rows={rows}
          sortable={false}
          density="fixed"
          stack
        />
      </div>
    );
  };
}

function rowsTable(trace: Trace) {
  const rows = trace.steps.flatMap((step) =>
    (step.checks ?? []).map((check) => ({
      key: step.id,
      step: step.id,
      expected: check.expected,
      returned: check.actual,
      result: check.pass ? "match" : "differ",
    })),
  );
  // MI-1: at most 5 rows a table, so the 7 checks sit in two tables, in step order.
  const half = Math.ceil(rows.length / 2);
  return function RowChecks() {
    return (
      <div className="mt-4 flex flex-col gap-4">
        {[rows.slice(0, half), rows.slice(half)].map((part, i) => (
          <TableCard
            key={i}
            caption={`Rows expected and rows returned, part ${i + 1} of 2`}
            columns={columns(["step", "expected", "returned", "result"], ["expected", "returned"])}
            rows={part}
            sortable={false}
            density="fixed"
            stack
          />
        ))}
      </div>
    );
  };
}

export default function parts(): TopicParts {
  const trace = loadTraces().find((t) => t.id === TRACE);
  if (!trace) throw new Error(`no trace ${TRACE}`);
  const views = loadViews(trace);
  return {
    trace,
    components: { LogLines: logLines(trace, views), Commits: commitsTable(trace), RowChecks: rowsTable(trace) },
    lede: "Step through commits to db.orders, then point at a commit or a file to read what it holds.",
    walk: { label: "Commit walkthrough", empty: "The table does not exist yet." },
    boards: <BoardDeck label="Delta log boards" boards={[...deltaBoards(trace, views), productionEntry("delta-log-same-commit", "Where a Delta table sits: the writer and upkeep job, the files and log, and the reader.")]} />,
    stage: <DeltaBlock views={blockViews(views)} />,
  };
}
