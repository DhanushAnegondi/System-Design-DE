"use client";

// Pick an input and a scope; the rows before and after are the ones the capture read back.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, counted, days, rowsOf, type Row } from "./scenes";

type Case = { value: string; label: string; before: Row[]; after: Row[] };

const { practice, empty } = capture;
const from = (value: string, label: string, after: { rows: unknown }, before: { rows: unknown }): Case => ({ value, label, before: rowsOf(before.rows), after: rowsOf(after.rows) });

const INPUTS: Record<string, { label: string; cases: Case[] }> = {
  corrected: {
    label: "Corrected 07-02",
    cases: [
      from("filter", "Filter", practice.filter, practice.before),
      from("dynamic", "Dynamic", practice.dynamic, practice.before),
      from("table", "Whole table", practice.table_overwrite, practice.before),
    ],
  },
  empty: {
    label: "Empty 07-03",
    cases: [
      from("filter", "Filter", empty.filter.after, empty.filter.before),
      from("dynamic", "Dynamic", empty.dynamic.after, empty.dynamic.before),
      from("delete", "Delete", empty.delete.after, empty.delete.before),
    ],
  },
};

export function ScopePicker() {
  const [input, setInput] = useState("corrected");
  const [scope, setScope] = useState("filter");
  const { cases } = INPUTS[input];
  const chosen = cases.find((c) => c.value === scope) ?? cases[0];

  return (
    <div className="mt-6 flex flex-col gap-2">
      <Segmented label="Input" variant="pills" value={input} onChange={setInput} options={Object.entries(INPUTS).map(([value, { label }]) => ({ value, label }))} />
      <Segmented label="Scope" variant="pills" value={chosen.value} onChange={setScope} options={cases.map(({ value, label }) => ({ value, label }))} />
      <Rows caption="Before the write" rows={days(chosen.before)} />
      <Rows caption="After the write" rows={days(chosen.after)} />
      <p role="status">Left in the table: {counted(chosen.after)}.</p>
    </div>
  );
}
