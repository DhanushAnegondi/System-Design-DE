"use client";

// Pick a rule; the table shows the rows the capture read back after each of the same three batches.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, DAYS, rawCount, short, shown } from "./scenes";

const { rules } = capture;
type Revision = [day: string, revision: number, readings: number, max: number];

const revised = (rows: unknown, day: string) =>
  (rows as Revision[]).filter((r) => r[0] === day).map((r) => `rev ${r[1]}: ${r[2]}, ${r[3].toFixed(1)}`).join("; ") || "none";

const lookbackRaw = rawCount(rules.lookback.batches[2].raw_per_day, DAYS[0]);

const CHOICES = [
  { value: "drop", label: "Drop", says: `${rules.drop.set_aside.join(" and ")} were set aside, so 07-01 and 07-02 never change after they are first published.` },
  { value: "lookback", label: "Look back 1 day", says: `07-01 is older than the lookback: its published row still counts 2, with ${lookbackRaw} readings in raw. Nothing failed.` },
  { value: "reopen", label: "Reopen", says: "Every published day matches its raw readings." },
] as const;

const TABLES = [
  { value: "one", label: "One row a day" },
  { value: "revision", label: "Keep revisions" },
];

export function RulePicker() {
  const [table, setTable] = useState("one");
  const [value, setValue] = useState("reopen");
  const chosen = CHOICES.find((c) => c.value === value)!;
  const kept = table === "revision";
  const cell = (batch: number, day: string) =>
    kept ? revised(rules.revision.batches[batch].revisions, day) : shown(rules[chosen.value].batches[batch].daily, day);

  return (
    <div className="mt-6 flex min-w-0 flex-col gap-2">
      <Segmented label="Published table" variant="pills" value={table} onChange={setTable} options={TABLES} />
      {!kept && <Segmented label="Late data rule" variant="pills" value={value} onChange={setValue} options={[...CHOICES]} />}
      <Rows
        caption="Published rows per day (readings, highest temperature)"
        rows={DAYS.map((day) => ({ day: short(day), "after B1": cell(0, day), "after B2": cell(1, day), "after B3": cell(2, day) }))}
      />
      <p role="status" className="min-h-12">{kept ? "A changed day gets a new row with a higher number. The first number shown stays." : chosen.says}</p>
    </div>
  );
}
