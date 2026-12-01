import { CodeBlock } from "@/components/proto/cards/code-block";
import { TableCard } from "@/components/proto/tables/table-card";
import { GENERATED } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";

type Row = Record<string, string | number | null>;
type Checks = Record<"counts" | "snapshots" | "row_drops", { file: string; sql: string; columns: string[]; rows: Row[] }>;

/** One sql/observe/ query and the rows scripts/check_table.py got from the captured table. */
export function TableCheck({ check, caption }: { check: keyof Checks; caption: string }) {
  const { file, sql, columns, rows } = loadListed(GENERATED, "checks/orders.json", (data) => data as Checks)[check];

  return (
    <div className="mt-4 flex min-w-0 flex-col gap-3">
      <CodeBlock lang="sql" code={sql.trimEnd()} caption={file} />
      <TableCard
        caption={caption}
        columns={columns.map((key) => ({
          key,
          label: key,
          kind: key === "operation" ? "text" : "number",
          align: key === "operation" ? "left" : "right",
        }))}
        rows={rows.map((row, i) => ({ key: String(i), ...Object.fromEntries(Object.entries(row).map(([k, v]) => [k, v ?? "-"])) }))}
        sortable={false}
        density="fixed"
      />
      {rows.length === 0 && <p className="font-mono text-mono-md text-muted-foreground">no rows returned</p>}
    </div>
  );
}
