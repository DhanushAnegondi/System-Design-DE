import { Reveal } from "@/components/page/reveal";
import { TableCard, type Column } from "@/components/proto/tables/table-card";
import { onlyExcluded } from "@/lib/reconciliation";
import { GENERATED } from "@/lib/trace/load";
import { loadListed } from "@/lib/trace/manifest";

type Verify = {
  extract_rows: number | null;
  results: Record<string, Record<string, string | number>[]>;
};

const moments = [
  { id: "load_0003_run2", label: "rerun" },
  { id: "backfill", label: "backfill" },
];
const loads = ["naive", "idempotent"];
// The sql/verify/ files that return offending rows; 010 and 040 report values and have no pass or fail.
const checks = ["020_duplicate_keys", "030_diff_source", "050_extract_duplicates"];

const column = (key: string, label: string, kind: Column["kind"] = "text"): Column => ({
  key,
  label,
  kind,
  align: kind === "number" ? "right" : "left",
});

export function outcome({ extract_rows, results }: Verify, check: string, after: string) {
  // With no extract the capture ran 050 over an empty table, which proves nothing.
  if (check === "050_extract_duplicates" && extract_rows === null) return "N/A: no hourly extract";
  const found = results[check];
  if (!found.length) return "pass";
  // "word: detail": TableCard puts the word in the pill and the detail beside it.
  const count = `fail: ${found.length} ${found.length === 1 ? "row" : "rows"}`;
  // A duplicate check is only useful with the key and how many copies it saw.
  if (check === "050_extract_duplicates") return `${count}, ${found.map((r) => `${r.order_id} with ${r.copies} copies`).join("; ")}`;
  // Expected only after the backfill, and only when the orders its rule leaves out explain every row.
  const excluded = after === "backfill" && found.every((r) => r.side === "missing_in_target") && onlyExcluded(found as { order_id: string }[]);
  return check === "030_diff_source" && excluded ? `${count}, all expected exclusions` : count;
}

function Result({ caption, columns, rows, stack }: { caption: string; columns: Column[]; rows: Record<string, string | number>[]; stack?: boolean }) {
  // A stacked table is a labelled block per row on a phone: it wraps between words and never scrolls.
  return (
    <figure className="mt-6 flex min-w-0 flex-col gap-3">
      <figcaption aria-hidden="true">{caption}</figcaption>
      <TableCard caption={caption} columns={columns} rows={rows} sortable={false} density="fixed" stack={stack} wrap={stack} />
    </figure>
  );
}

/** Captured sql/verify/ results, naive against idempotent: one check table per run, so each fits the column. */
export function ResultTables({ dir = GENERATED }: { dir?: string }) {
  const runs = moments.flatMap((moment) =>
    loads.map((load) => ({
      key: `${load}-${moment.id}`,
      after: moment.label,
      load,
      verify: loadListed(dir, `verify/${load}/${moment.id}.json`, (data) => data as Verify),
    })),
  );

  return (
    <>
      {moments.map((moment) => {
        const after = runs.filter((r) => r.after === moment.label);
        return (
          <Result
            key={moment.id}
            caption={`Checks after the ${moment.label}`}
            stack
            columns={[column("check", "check"), ...after.map((r) => column(r.load, r.load, "status"))]}
            rows={checks.map((check) => ({
              check,
              // One extract feeds both loads; an outcome with a detail is written once and the next column points back.
              ...Object.fromEntries(
                after.map((r, i) => {
                  const text = outcome(r.verify, check, r.after);
                  const first = after[0];
                  const same = i > 0 && text.includes(":") && text === outcome(first.verify, check, first.after);
                  return [r.load, same ? `${text.split(":")[0]}: same as ${first.load}` : text];
                }),
              ),
            }))}
          />
        );
      })}
      <Reveal label="Show totals in the target table">
      <Result
        caption="Totals in the target table"
        stack
        columns={[
          column("after", "after"),
          column("load", "load"),
          column("row_count", "rows", "number"),
          column("order_count", "orders", "number"),
          column("amount", "Sum of order amounts", "number"),
        ]}
        rows={runs.map((r) => ({ key: r.key, after: r.after, load: r.load, ...r.verify.results["010_totals"][0] }))}
      />
      </Reveal>
    </>
  );
}
