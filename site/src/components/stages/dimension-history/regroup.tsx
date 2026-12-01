"use client";

// The same five rides counted by zone, once per way of keeping zone_name. Every row is a captured result.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { TableCard } from "@/components/proto/tables/table-card";

export type Choice = { value: string; label: string; says: string; rows: [groupedBy: string, zone: string, rides: number][] };

export function RegroupPicker({ choices }: { choices: Choice[] }) {
  const [value, setValue] = useState(choices[0].value);
  const choice = choices.find((c) => c.value === value)!;
  return (
    <div className="mt-4 flex min-w-0 flex-col gap-3">
      <Segmented variant="pills" label="How the zone keeps history" options={choices} value={value} onChange={setValue} />
      {/* The zone leads: the table keys its rows by the first column. */}
      <TableCard
        caption="Station S1's five July rides by zone"
        columns={["zone", "rides", "grouped by"].map((key) => ({ key, label: key, kind: "text" as const, align: "left" as const }))}
        rows={choice.rows.map(([by, zone, rides]) => ({ zone, rides: String(rides), "grouped by": by }))}
        sortable={false}
        density="fixed"
        stack
        wrap
      />
      <p aria-live="polite" className="mt-0! min-h-12">{choice.says}</p>
    </div>
  );
}
