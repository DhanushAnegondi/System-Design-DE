// This concept's parts. Every number is from generated/reconciliation/<topic>.json, the copy of
// data/<topic>/derived/reconciliation.json (scripts/reconcile_orders.py over the question page's capture); the code shown is the files that ran.
import { readFileSync } from "node:fs";
import { BoardDeck } from "@/components/boards";
import { productionEntry } from "@/components/preview/production-entry";
import { reconciliationBoards } from "./boards";
import { join } from "node:path";
import type { Derived } from "@/components/page/how-made";
import type { TopicParts } from "@/components/page/topic-page";
import { CodeBlock } from "@/components/proto/cards/code-block";
import { FlowStage } from "@/components/proto/stage/flow-stage";
import { loadStage } from "@/components/proto/stage/load";
import { TableCard, type Column } from "@/components/proto/tables/table-card";
import { GENERATED, loadTraces } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";
import { Compare } from "./compare";
import { failing, walkthrough, type Moment } from "./steps";

const SLUG = "source-target-reconciliation";
// The build runs in site/.
const repo = (path: string) => readFileSync(join(process.cwd(), "..", path), "utf8").replace(/\r\n/g, "\n");

const column = (key: string, label: string, kind: Column["kind"] = "text"): Column => ({
  key,
  label,
  kind,
  align: kind === "number" ? "right" : "left",
});

// MI-1: at most 5 rows a table, so a longer list sits in two tables of equal size under one caption.
function Table({ caption, columns, rows }: { caption: string; columns: Column[]; rows: Record<string, string | number>[] }) {
  const half = rows.length > 5 ? Math.ceil(rows.length / 2) : rows.length;
  const parts = rows.length > half ? [rows.slice(0, half), rows.slice(half)] : [rows];
  return (
    <figure className="mt-6 flex min-w-0 flex-col gap-3">
      <figcaption aria-hidden="true">{caption}</figcaption>
      {parts.map((part, i) => (
        <TableCard key={i} caption={parts.length > 1 ? `${caption}, part ${i + 1} of ${parts.length}` : caption} columns={columns} rows={part} sortable={false} density="fixed" stack wrap />
      ))}
    </figure>
  );
}

const Sql = ({ path }: { path: string }) => (
  <div className="mt-4">
    <CodeBlock lang="sql" code={repo(path).trimEnd()} caption={path} wrap />
  </div>
);

export default function parts(): TopicParts {
  const { moments, script, command } = loadListed(GENERATED, `reconciliation/${SLUG}.json`, (d) => d as Derived & { moments: Moment[] });
  const traces = loadTraces();
  const traced = (id: string) => {
    const found = traces.find((t) => t.id === id);
    if (!found) throw new Error(`no trace ${id}`);
    return found;
  };
  const trace = walkthrough(traced("question-loads"), traced("question-naive"), moments);
  const at = (load: string, step: string) => {
    const found = moments.find((m) => m.load === load && m.step === step);
    if (!found) throw new Error(`no comparison for ${load} ${step}`);
    return found;
  };
  const rerun = at("idempotent", "load-0003-run2");
  const naive = at("naive", "load-0003-run2");
  const backfill = at("idempotent", "backfill-commit");
  const python = /# \[python-check\]\n([\s\S]*?)# \[\/python-check\]/.exec(repo("scripts/reconcile_orders.py"));
  if (!python) throw new Error("no python-check block in scripts/reconcile_orders.py");

  return {
    trace,
    derived: { script, command },
    lede: "Compare what the source holds with what the target holds, so a load that lost or doubled rows cannot pass unnoticed. Step through six states of the hourly orders loads and watch the checks.",
    walk: { label: "Reconciliation walkthrough", empty: "No load has run yet.", fit: true },
    boards: <BoardDeck label="Reconciliation boards" boards={[...reconciliationBoards, productionEntry(SLUG, "Airflow runs a Spark check after each load, comparing PostgreSQL with the Iceberg table on S3.")]} />,
    stage: (
      <FlowStage data={loadStage(SLUG, trace)}>
        <Compare moments={moments} />
      </FlowStage>
    ),
    components: {
      Numbers: () => (
        <Table
          caption="Three states against the source, and the checks that fail"
          columns={[
            column("state", "state"),
            column("rows", "rows", "number"),
            column("orders", "orders", "number"),
            column("amount", "sum of amount", "number"),
            column("fails", "checks that fail"),
          ]}
          rows={[
            { state: "source", ...rerun.source, fails: "reference" },
            ...Object.entries({ "idempotent rerun": rerun, "naive rerun": naive, backfill }).map(([state, m]) => ({
              state,
              ...m.target,
              fails: failing(m).join(", ") || "none",
            })),
          ]}
        />
      ),
      Lost: () => (
        <Table
          caption="Rows 020_key_diff returns after the backfill: all missing from the target"
          columns={[column("order_id", "order_id", "id"), column("status", "status"), column("amount", "amount", "number")]}
          rows={backfill.missing}
        />
      ),
      Copies: () => (
        <Table
          caption={`First 6 of ${naive.row_diff} rows the row diff returns on the naive rerun`}
          columns={[
            column("side", "side"),
            column("order_id", "order_id", "id"),
            column("status", "status"),
            column("amount", "amount", "number"),
          ]}
          // An order has several extra copies, so TableCard needs its own row key.
          rows={naive.row_diff_rows.slice(0, 6).map(({ side, order_id, status, amount }, key) => ({ key, side, order_id, status, amount }))}
        />
      ),
      RowDiff: () => <Sql path="sql/verify/030_diff_source.sql" />,
      Eligible: () => <Sql path={`sql/${SLUG}/030_eligible_source.sql`} />,
      Totals: () => <Sql path={`sql/${SLUG}/010_counts_and_sums.sql`} />,
      Keys: () => <Sql path={`sql/${SLUG}/020_key_diff.sql`} />,
      // shortcut: CodeBlock knows sql and json only; sql styles nothing, so Python shows as plain code.
      Python: () => (
        <div className="mt-4">
          <CodeBlock lang="sql" code={python[1].trimEnd()} caption="scripts/reconcile_orders.py" wrap />
        </div>
      ),
      Gates: () => (
        <Table
          caption="Where the checks run and what a failure does. Proposed"
          columns={[column("when", "when"), column("compare", "compare"), column("failure", "on failure")]}
          rows={[
            { when: "before publish", compare: "source snapshot against the batch as it would be published", failure: "do not publish; readers keep the old data" },
            { when: "after publish", compare: "source snapshot against the published table", failure: "alert, hold downstream jobs, repair and compare again" },
          ]}
        />
      ),
    },
  };
}

