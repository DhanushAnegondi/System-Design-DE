"use client";

// Pick how the rows move and see what crosses. The counts are the same every time.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { capture, STATIONS, SUBTOTALS, total } from "./scenes";

const WAYS = {
  raw: { label: "Send rows", caption: "Send every ride", crossing: capture.raw.rows_crossing, what: (s: (typeof STATIONS)[number]) => `${total(s)} ride rows` },
  local: { label: "Sub-total first", caption: "Send one sub-total per station and worker", crossing: capture.local.rows_crossing, what: (s: (typeof STATIONS)[number]) => `sub-totals ${SUBTOTALS.filter((t) => t.station === s).map((t) => t.n).join(", ")}` },
  placed: { label: "Already by station", caption: "Each worker already holds one whole station", crossing: capture.by_station.rows_crossing, what: () => "nothing" },
} as const;

export function Ways() {
  const [value, setValue] = useState<keyof typeof WAYS>("raw");
  const way = WAYS[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="How the rows move" variant="pills" value={value} onChange={(v) => setValue(v as keyof typeof WAYS)} options={Object.entries(WAYS).map(([key, w]) => ({ value: key, label: w.label }))} />
      <Simulated />
      <Rows key={value} caption={way.caption} rows={STATIONS.map((s) => ({ station: s, "what crosses": way.what(s), "rides counted": String(total(s)) }))} />
      <p>Rows that cross: {way.crossing}.</p>
    </div>
  );
}
