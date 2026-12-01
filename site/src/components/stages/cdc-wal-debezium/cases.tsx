"use client";

// The failed run, the empty rerun and the late change, one at a time. Rows come from the server (data.tsx).
import { useState } from "react";
import { Rows, type Cells } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";

export type Case = { value: string; label: string; before: string[]; tables: { caption: string; rows: Cells[] }[]; after: string[] };

export function CasePicker({ cases }: { cases: Case[] }) {
  const [value, setValue] = useState(cases[0].value);
  const chosen = cases.find((c) => c.value === value)!;
  return (
    <div className="mt-4 flex min-w-0 flex-col">
      <Segmented variant="pills" label="What happens to the run" options={cases} value={value} onChange={setValue} />
      {chosen.before.map((line) => <p key={line}>{line}</p>)}
      {chosen.tables.map((table) => <Rows key={table.caption} {...table} />)}
      {chosen.after.map((line) => <p key={line}>{line}</p>)}
    </div>
  );
}
