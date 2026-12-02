"use client";

// The two things a reader changes: the layout behind one question, and where a seat total is read from.
import { useState } from "react";
import { Code, Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, cells, joinsOf, LAYOUTS, type Layout } from "./scenes";

export function Layouts() {
  const [layout, setLayout] = useState<Layout>("star");
  const { sql, rows } = capture.practice.queries[layout];
  const chosen = LAYOUTS.find((l) => l.id === layout)!;
  return (
    <div className="mt-6 flex flex-col gap-2">
      <Segmented label="Layout" variant="pills" value={layout} onChange={(v) => setLayout(v as Layout)} options={LAYOUTS.map(({ id, label }) => ({ value: id, label }))} />
      <p role="status">{`${chosen.label}: ${joinsOf(layout)} joins.`}</p>
      <Code>{sql.replaceAll("shapes.", "")}</Code>
      <Rows caption="Euros by region and billing period" rows={cells(rows, ["region", "billing period", "euros"])} />
    </div>
  );
}

const SUMS = {
  account: { label: "One row per account", query: "SELECT sum(seats) FROM dim_account WHERE is_current;", seats: capture.practice.seats.one_row_per_account_sum, said: "each account counted once" },
  invoice: { label: "Every invoice row", query: "SELECT sum(seats) FROM obt_invoice;", seats: capture.practice.seats.one_big_table_sum, said: "each account counted once per invoice" },
};

export function Seats() {
  const [from, setFrom] = useState<keyof typeof SUMS>("account");
  const { query, seats, said } = SUMS[from];
  return (
    <div className="mt-6 flex flex-col gap-2">
      <Segmented label="Add up seats over" variant="pills" value={from} onChange={(v) => setFrom(v as keyof typeof SUMS)} options={Object.entries(SUMS).map(([value, { label }]) => ({ value, label }))} />
      <Code>{query}</Code>
      <p role="status">{`${seats} seats: ${said}.`}</p>
    </div>
  );
}
