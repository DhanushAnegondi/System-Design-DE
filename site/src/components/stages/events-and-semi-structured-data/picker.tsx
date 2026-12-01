"use client";

// Pick a delivery: what each way of reading its temperature returned in the captured query, and what the loader did.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { elements, first } from "./scenes";

const CHOICES = [
  { value: "3", label: "JSON null" },
  { value: "5", label: "new key" },
  { value: "8", label: "text" },
];

const sql = (value: unknown) => (value === null ? "SQL NULL" : String(value));

export function Picker() {
  const [value, setValue] = useState("3");
  const id = Number(value);
  const outcome = first.find((o) => o.id === id)!;
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Which delivery to read" variant="pills" value={value} onChange={setValue} options={CHOICES} />
      <Rows
        caption="What each way of reading returns"
        rows={elements.filter((r) => r[0] === id).map((r) => ({
          probe: String(r[4]),
          "-> 'temp_c'": r[6] === "null" ? "JSON null" : sql(r[6]),
          "->> 'temp_c'": sql(r[7]),
          "->> 'temperature_c'": sql(r[8]),
        }))}
      />
      <p data-said="">
        Delivery d{id}, version {outcome.version}: {outcome.outcome}
        {outcome.reason ? `, ${outcome.reason}` : ""}.
      </p>
    </div>
  );
}
