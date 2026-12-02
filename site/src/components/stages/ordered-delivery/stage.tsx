"use client";

// The sender the reader picks, the records of this request, and what b1 looks like on the map afterwards. One column.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { sent, type Sender } from "./scenes";
import { Simulated } from "@/components/proto/readouts/simulated";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const SENDERS = [
  { value: "naive", label: "Naive batches" },
  { value: "one_per_key", label: "One per bike" },
];

export function OrderStage() {
  const step = useStep();
  const [sender, setSender] = useState<Sender>("naive");
  const at = step ? step.index : -1;
  const { records, b1 } = sent(sender, at);
  const said = at < 0 ? "" : b1.length ? `b1 stored ${b1.map((e) => e[1]).join(", ")}: map says ${b1[b1.length - 1][2]}` : "b1 stored none: no status yet";
  const head = at < 0 ? "nothing sent yet" : records.length ? `request ${at + 1}` : "nothing left to send";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-2">
      <Segmented label="Sender" variant="pills" value={sender} onChange={(value) => setSender(value as Sender)} options={SENDERS} />
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} 176`} className="mx-auto block w-full" role="img" aria-label={`${head}. ${records.map((r) => `${r.name}${r.failed ? " failed" : ""}`).join(", ")}. ${said}`}>
        <text x={WIDTH / 2} y={14} textAnchor="middle" className={ink}>{head}</text>
        {records.map((r, i) => (
          <g key={r.name} data-record="" transform={`translate(70 ${24 + i * 32})`}>
            <rect width={200} height={26} rx={6} className={r.failed ? "fill-plate stroke-edge" : "fill-(--accent-tint) stroke-accent"} />
            <text x={100} y={17} textAnchor="middle" className={r.failed ? muted : ink}>{r.failed ? `${r.name} failed` : r.name}</text>
          </g>
        ))}
        {said && <text data-said="" x={WIDTH / 2} y={168} textAnchor="middle" className="fill-accent font-mono text-[11px] font-medium">{said}</text>}
      </svg>
    </div>
  );
}
