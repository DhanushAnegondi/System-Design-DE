"use client";

// Pick a moment of the run and see what the view returns, and which table it comes from.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture, held, rates } from "./scenes";

const { s1, s2, s5 } = capture;

const MOMENTS = {
  building: { label: "Building", version: 1, view: s1.view, note: "rates_v2 exists beside it, and the view does not read it." },
  published: { label: "Published", version: 2, view: s2.view, note: `Release row: ${held(s2.release)}.` },
  back: { label: "Rolled back", version: 1, view: s5.roll_back.view, note: `Release row: ${held(s5.roll_back.release)}.` },
};
type Key = keyof typeof MOMENTS;

export function Versions() {
  const [value, setValue] = useState<Key>("building");
  const now = MOMENTS[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented
        label="Which moment" variant="pills" value={value} onChange={(v) => setValue(v as Key)}
        options={Object.entries(MOMENTS).map(([key, m]) => ({ value: key, label: m.label }))}
      />
      <Rows caption={`current_rates, read from rates_v${now.version}`} rows={rates(now.view).map(([zone, cents]) => ({ zone: String(zone), "cents a minute": Number(cents) }))} />
      <p>{now.note}</p>
    </div>
  );
}
