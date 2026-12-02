"use client";

// Two choices of two: how the bill is written (what is left to read), and what kind of consumer reads the log.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture } from "./scenes";

const { s1, s2, kafka } = capture;

export function Writes() {
  const [value, setValue] = useState("rows");
  const { seen_before_error: before, after_rollback: after } = s2;
  const counted = (moment: string, c: typeof before) => ({ moment, charges: String(c.charges), totals: String(c.night_total), "run records": String(c.bill_run) });
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="How the bill is written" variant="pills" value={value} onChange={setValue} options={[{ value: "rows", label: "Row by row" }, { value: "one", label: "One transaction" }]} />
      {value === "rows" ? (
        <Rows caption="Rows left to read" rows={[{ moment: "after c3 is refused", charges: String(s1.charges) }]} />
      ) : (
        <Rows caption="Rows another session counts" rows={[counted("before c3 is refused", before), counted("after rollback", after)]} />
      )}
    </div>
  );
}

const LEVELS = ["read_uncommitted", "read_committed"] as const;
// The captured log (k1): the uncommitted reader's records. Offsets 2 and 5 are given to neither: the markers.
const LOG = kafka.k1.read_uncommitted as [number, string][];
const KEPT = new Set((kafka.k1.read_committed as [number, string][]).map(([offset]) => offset));
const MARKERS: Record<number, string> = { 2: "commit marker", 5: "abort marker" };

export function Consumers() {
  const [level, setLevel] = useState<(typeof LEVELS)[number]>("read_uncommitted");
  const last = LOG[LOG.length - 1][0];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Which records each consumer is given" variant="pills" value={level} onChange={(v) => setLevel(v as typeof level)} options={LEVELS.map((value) => ({ value, label: value }))} />
      <ol aria-label="The partition, offset by offset" className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(6rem,1fr))] gap-1 text-center font-mono text-mono-sm">
        {Array.from({ length: last + 1 }, (_, offset) => {
          const value = LOG.find(([at]) => at === offset)?.[1];
          const aborted = value !== undefined && !KEPT.has(offset);
          const given = value !== undefined && (level === "read_uncommitted" || !aborted);
          return (
            <li key={offset} data-offset={offset} data-value={value} data-given={given ? "" : undefined} className={`rounded-sm border px-1 py-1 ${given ? "border-accent bg-(--accent-tint) text-ink" : "border-edge text-muted-foreground"}`}>
              <span className="block text-muted-foreground">offset {offset}</span>{" "}
              <span className="block">{value === undefined ? MARKERS[offset] : value}</span>{" "}
              <span className="block">{given ? "given" : "not given"}</span>
              {aborted && <span className="block">aborted</span>}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
