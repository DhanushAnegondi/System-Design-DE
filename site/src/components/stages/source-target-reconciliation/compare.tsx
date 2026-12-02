"use client";

// The walkthrough object: source against target at the compared moment the player is on.
import { TableCard, type Column } from "@/components/proto/tables/table-card";
import { onlyExcluded } from "@/lib/reconciliation";
import { useStep } from "@/player/provider";
import { walkId, type Moment } from "./steps";

const column = (key: string, kind: Column["kind"] = "number"): Column => ({
  key,
  label: key,
  kind,
  align: kind === "number" ? "right" : "left",
});

export function Comparison({ moment }: { moment: Moment | undefined }) {
  // Row names are the names a step's caption fails on (steps.ts).
  const row = (check: string, source?: string | number, target?: string | number, ok?: boolean) => ({
    check,
    source: source ?? "",
    target: target ?? "",
    result: ok === undefined ? "skipped" : ok ? "pass" : "fail",
  });
  const { source, target, missing, unexpected, row_diff_rows: differing } = moment ?? {};
  // For the two diffs each side counts what only it holds.
  const only = (side: string) => differing?.filter((r) => r.side === side).length;
  const rows = [
    row("row count", source?.rows, target?.rows, moment && moment.source.rows === moment.target.rows),
    row("distinct orders", source?.orders, target?.orders, moment && moment.source.orders === moment.target.orders),
    row("sum of amount", source?.amount, target?.amount, moment && moment.source.amount === moment.target.amount),
    row("key diff", missing?.length, unexpected?.length, moment && !moment.missing.length && !moment.unexpected.length),
    row("row diff", only("missing_in_target"), only("extra_in_target"), moment && moment.row_diff === 0),
  ];
  return (
    <div className="flex min-w-0 max-w-3xl flex-col gap-3">
      <TableCard
        caption="Source against target"
        columns={[column("check", "text"), column("source"), column("target"), column("result", "status")]}
        rows={rows}
        sortable={false}
        density="fixed"
        stack
      />
      <p className="text-muted-foreground">For key diff and row diff, each side counts what only it holds.</p>
      {missing && missing.length > 0 && (
        <p className="font-mono text-mono-md wrap-anywhere">Missing from the target: {missing.map((r) => r.order_id).join(", ")}</p>
      )}
      {moment?.step === "backfill-commit" && !moment.unexpected.length && onlyExcluded(moment.missing) && <p>Expected: excluded by the corrected rule.</p>}
    </div>
  );
}

export function Compare({ moments }: { moments: Moment[] }) {
  const step = useStep();
  return <Comparison moment={moments.find((m) => walkId(m) === step?.id)} />;
}
