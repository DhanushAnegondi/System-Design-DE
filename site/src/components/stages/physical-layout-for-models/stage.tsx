"use client";

// The chosen layout as blocks: twelve months, or one table. The blocks the captured plan read are filled.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { count, MONTHS, plan, QUERIES, type Layout } from "./scenes";

const block = "flex min-h-11 items-center justify-center rounded-md border font-mono text-mono-sm";
const on = "border-accent bg-(--accent-tint) font-medium";
const off = "border-edge bg-plate text-muted-foreground";

export function LayoutStage() {
  const step = useStep();
  const [layout, setLayout] = useState<Layout>("monthly");
  const query = step ? QUERIES[step.index] : undefined;
  const run = query && plan(query.id, layout);
  const read: string[] = run?.partitions ?? [];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-3">
      <Segmented label="Layout" variant="pills" value={layout} onChange={(v) => setLayout(v as Layout)} options={[{ value: "monthly", label: "Monthly partitions" }, { value: "plain", label: "One table" }]} />
      {layout === "monthly" ? (
        <div className="grid w-full grid-cols-4 gap-2">
          {MONTHS.map((month, i) => {
            const hit = read.includes(`2026_${String(i + 1).padStart(2, "0")}`);
            return <span key={month} data-month="" data-read={hit ? "" : undefined} className={`${block} ${hit ? on : off}`}>{month}</span>;
          })}
        </div>
      ) : (
        <div className={`${block} w-full ${run ? on : off}`}>fct_ride, all 360 rides</div>
      )}
      <p data-said="" className="text-center font-mono text-mono-sm" role="status">
        {run
          ? `${layout === "monthly" ? `${read.length} of 12 months read` : "The one table read"}, ${count(run.buffers, "buffer")}.`
          : "No query has run yet."}
      </p>
    </div>
  );
}
