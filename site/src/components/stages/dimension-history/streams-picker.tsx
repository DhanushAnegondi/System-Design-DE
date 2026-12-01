"use client";

// Pick when the task ran; the versions and ride counts are the simulation's (data/cdc/streams/simulated.json).
import { useState } from "react";
import { Rows, type Cells } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";

export type Run = { value: string; label: string; rows: Cells[]; says: string };

export function StreamPicker({ runs }: { runs: Run[] }) {
  const [value, setValue] = useState(runs[0].value);
  const run = runs.find((r) => r.value === value)!;
  return (
    <div className="mt-6 flex min-w-0 flex-col gap-2">
      <Segmented label="When the task runs" variant="pills" value={value} onChange={setValue} options={runs} />
      <Rows caption="Station S1 versions" rows={run.rows} />
      <p role="status" className="min-h-12">{run.says}</p>
    </div>
  );
}
