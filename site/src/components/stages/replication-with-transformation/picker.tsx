"use client";

// The three ways side by side in time: what the copy stores, and what the analyst may read.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, short } from "./scenes";

type Cell = string | number | null;
const { s1, s8 } = capture;
const said = (value: Cell) => (value === null ? "empty" : String(value));
const first = (names: string[], rows: Cell[][]) =>
  rows.slice(0, 3).map((row) => Object.fromEntries(names.map((name, i) => [name, said(row[i])])));

const asis = first(["rider", "name", "email", "phone", "born", "zone"], s1.asis.rows as Cell[][]);
const masked = first(
  ["rider", "email token", "phone", "born", "zone"],
  (s1.masked.riders.rows as Cell[][]).map(([rider, token, ...rest]) => [rider, short(String(token)), ...rest]),
);
const view = first(["rider", "email domain", "phone", "born", "zone"], s8.view.rows as Cell[][]);

const CHOICES = [
  { value: "asis", label: "As-is" },
  { value: "copy", label: "Masked on copy" },
  { value: "read", label: "Masked at read" },
];
const SAID: Record<string, string> = {
  asis: "The analyst reads this stored table, so every personal value is in front of them.",
  copy: "The analyst reads this stored table: no name and no full address or number is in it.",
  read: `The analyst reads the view. Asking for the table under it gives permission denied (error ${s8.table.sqlstate}).`,
};

export function Picker() {
  const [way, setWay] = useState("asis");
  return (
    <div className="mt-4 flex min-w-0 flex-col items-start">
      <Segmented label="Which way to copy" variant="pills" value={way} onChange={setWay} options={CHOICES} />
      <div className="w-full min-w-0">
        <Rows caption="What the copy stores, first three riders" rows={way === "copy" ? masked : asis} />
        {way === "read" && <Rows caption="What the analyst reads, first three riders" rows={view} />}
      </div>
      <p data-said="">{SAID[way]}</p>
    </div>
  );
}
