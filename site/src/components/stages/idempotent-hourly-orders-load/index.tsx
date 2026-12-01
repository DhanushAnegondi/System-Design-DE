// This question's own parts: the walkthrough over its diagram, and what its MDX names.
import { BoardDeck } from "@/components/boards/deck";
import { BoardView } from "@/components/boards/view";
import { ArchitectureDiagram } from "@/components/proto/architecture/architecture-diagram";
import { loadViews } from "@/components/page/concept-data";
import { Estimate } from "@/components/page/estimate";
import { ResultTables } from "@/components/page/result-tables";
import { CodeCard } from "@/components/page/data-blocks";
import { Reveal } from "@/components/page/reveal";
import type { TopicParts } from "@/components/page/topic-page";
import { VariantScope, type Variant } from "@/components/page/variant-scope";
import { TableCard } from "@/components/proto/tables/table-card";
import { productionEntry } from "@/components/preview/production-entry";
import type { PageEntry } from "@/content/registry";
import { GENERATED, loadTraces } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";
import { hourlyBoards } from "./boards";
import { Walkthrough } from "./walkthrough";

// The captured 040_by_day.sql rows: one table per moment (at most 5 rows each, MI-1), a row per load and day.
const MOMENTS = [["load_0003_run2", "rerun"], ["backfill", "backfill"]];
function ByDay() {
  return (
    <Reveal label="Show rows and money by day">
      {MOMENTS.map(([id, after]) => {
        const rows = ["naive", "idempotent"].flatMap((load) => {
          const verify = loadListed(GENERATED, `verify/${load}/${id}.json`, (d) => d as { results: Record<string, Record<string, string | number>[]> });
          return verify.results["040_by_day"].map((row) => ({ key: `${load}-${row.placed_day}`, load, ...row }));
        });
        return (
          <div key={id} className="mt-4 min-w-0 first:mt-0">
            <p className="mb-2">After the {after}:</p>
            <TableCard
              caption={`Rows and money by day of placement after the ${after} (040_by_day)`}
              columns={[
                { key: "load", label: "load", kind: "text", align: "left" },
                { key: "placed_day", label: "day", kind: "text", align: "left" },
                { key: "row_count", label: "rows", kind: "number", align: "right" },
                { key: "amount", label: "amount", kind: "number", align: "right" },
              ]}
              rows={rows}
              sortable={false}
              density="fixed"
              stack
            />
          </div>
        );
      })}
    </Reveal>
  );
}

// The snapshot-log query as a code card and the rows it returned from the captured table.
function Snapshots() {
  const { sql, columns, rows } = loadListed(GENERATED, "checks/orders.json", (d) => d as Record<"snapshots", { sql: string; columns: string[]; rows: Record<string, string | number | null>[] }>).snapshots;
  return (
    <div className="flex min-w-0 flex-col gap-3">
      <CodeCard lang="sql">{sql}</CodeCard>
      <TableCard
        caption="Snapshot log of the table"
        columns={columns.map((key) => ({ key, label: key, kind: key === "operation" ? "text" : "number", align: key === "operation" ? "left" : "right" }))}
        rows={rows.map((row, i) => ({ key: String(i), ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ?? "-"])) }))}
        sortable={false}
        density="fixed"
      />
    </div>
  );
}

const SAMPLE = ["order_id", "status", "amount", "updated_at", "_load_id"];

export default function parts(entry: PageEntry): TopicParts {
  if (entry.kind !== "question") throw new Error(`${entry.slug}: not a question`);
  const traces = loadTraces().filter((t) => entry.traces.includes(t.id));
  const loads = traces.find((t) => t.id === "question-loads");
  if (!loads) throw new Error("no trace question-loads");
  const { variants } = loadListed(GENERATED, `architecture/${entry.architecture.id}.json`, (d) => d as { variants: Variant[] });

  // Rows of one data file the first merge wrote.
  const file = loads.steps.find((s) => s.id === "load-0002")?.diff.files.find((f) => f.kind === "data" && f.op === "write");
  const sample = file && (loadViews(loads)[`rows/${file.path}.json`] as { rows: Record<string, string | number>[]; total: number });
  if (!sample) throw new Error("no sample rows for load-0002");

  return {
    trace: loads,
    // Boards sit in a 1032 px column; the diagram keeps the full width.
    top: (
      <div data-wide className="mt-3 min-w-0 [&>div>:first-child]:mx-auto [&>div>:first-child]:w-fit">
        <BoardView
          staticView={<div className="mx-auto max-w-[1032px]"><BoardDeck label="Hourly load boards" boards={[...hourlyBoards, productionEntry("idempotent-hourly-orders-load", "The hourly load fed by change capture from the Postgres write-ahead log.")]} /></div>}
          interactiveView={
            <>
              <div className="mx-auto max-w-2xl">
                <p className="mt-2 text-muted-foreground">Pick a load, press play, and hover or tap a part of the diagram.</p>
              </div>
              {/* Only the replay is inside the scope: switching the load remounts everything in it. */}
              <VariantScope variants={variants} traces={traces}>
                <Walkthrough diagram={<ArchitectureDiagram id={entry.architecture.id} />} />
              </VariantScope>
            </>
          }
        />
      </div>
    ),
    components: {
      Estimates: () => <Estimate topic="orders" />,
      ScaleEstimates: () => <Estimate topic="orders-scale" section={false} />,
      ByDay,
      Snapshots,
      SampleRows: () => (
        <div className="mt-6 min-w-0">
          <TableCard
            title="db.orders"
            meta="one data file written by load_0002"
            columns={SAMPLE.map((key) => ({ key, label: key, kind: "text", align: "left" }))}
            rows={sample.rows.map((row) => Object.fromEntries(SAMPLE.map((key) => [key, row[key]])))}
            total={sample.total}
            sortable={false}
            density="fixed"
            stack
          />
        </div>
      ),
      Results: () => (
        <div className="min-w-0">
          <ResultTables />
        </div>
      ),
    },
    note: (
      <p>
        The write and commit frames reconstruct what changed between captures. The naive load is a second run of the same
        script on the same extract files. The size estimates are arithmetic from the stated assumptions.
      </p>
    ),
  };
}
