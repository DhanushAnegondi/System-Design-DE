// C15 chip, ported from `.chip` in the Iceberg Table Inside Out prototype, and the table counts the readouts show.
import NumberFlow from "@number-flow/react";
import type { State } from "@/player/types";

// --d-fast in styles/tokens.css; NumberFlow takes a number, and is instant under reduced motion by default.
const timing = { duration: 260 };

/** A labelled value in <data>. Numbers roll when they change. */
export function Value({ value }: { value: string | number }) {
  return (
    <data value={String(value)} className="text-ink tabular-nums">
      {typeof value === "number" ? (
        <NumberFlow value={value} transformTiming={timing} spinTiming={timing} opacityTiming={timing} />
      ) : (
        value
      )}
    </data>
  );
}

export function Chip({ label, value }: { label: string; value: string | number }) {
  return (
    <span className="inline-flex items-center gap-2 rounded-(--r-pill) border border-mid px-3 py-1 font-mono text-mono-sm whitespace-nowrap">
      <span className="text-muted-foreground">{label}</span> <Value value={value} />
    </span>
  );
}

/** What the readouts of one table say, from the folded state only. */
export function tableReadout({ files, pointers, rows }: State, table: string) {
  const metadata = pointers[`catalog:${table}`]?.split("/").pop();
  const snapshot = pointers[`main:${table}`];
  return {
    metadata: metadata ? `v${parseInt(metadata, 10)}` : null,
    snapshot: snapshot ? `${snapshot.slice(0, 4)}…${snapshot.slice(-4)}` : null,
    // shortcut: counts every data file in the state; filter by table when a trace holds two.
    dataFiles: Object.values(files).filter((f) => f.kind === "data" && f.op === "write").length,
    records: rows[table]?.length ?? 0,
  };
}
