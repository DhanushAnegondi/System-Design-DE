"use client";

// The same late event, handled three ways. The check under the table is the one a reader can run at work:
// events counted inside visits against events actually sent.
import { useState } from "react";
import { Rows } from "@/components/page/data-blocks";
import { Segmented } from "@/components/proto/controls/segmented";
import { AFTER, BEFORE, EVENTS, UPSERT } from "./scenes";

const sentFirst = EVENTS.filter((e) => !e.late).length;
const WAYS = {
  before: { label: "Before the late event", caption: "Before e5 arrives", visits: BEFORE, sent: sentFirst },
  rewrite: { label: "Late event, rewritten", caption: "e5 arrives and the visits are rebuilt", visits: AFTER, sent: EVENTS.length },
  upsert: { label: "Late event, upsert only", caption: "e5 arrives and rows are only added or updated", visits: UPSERT, sent: EVENTS.length },
} as const;

export function LateEvent() {
  const [value, setValue] = useState<keyof typeof WAYS>("before");
  const way = WAYS[value];
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="What happens to the visits" variant="pills" value={value} onChange={(v) => setValue(v as keyof typeof WAYS)} options={Object.entries(WAYS).map(([key, w]) => ({ value: key, label: w.label }))} />
      <Rows key={value} caption={way.caption} rows={way.visits.map((v) => ({ visit: `${v.start} to ${v.end}`, events: String(v.events) }))} />
      <p>
        {way.visits.reduce((sum, v) => sum + v.events, 0)} events counted in visits, {way.sent} events sent.
      </p>
    </div>
  );
}
