"use client";

// The window the reader picks, the record just read, the IDs remembered after it and its outcome. One column.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { hhmm, log, seenAfter, verdict, type Window } from "./scenes";

const WIDTH = 340;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";
const WINDOWS = [
  { value: "1", label: "1 minute" },
  { value: "10", label: "10 minutes" },
  { value: "20", label: "20 minutes" },
];

export function DedupStage() {
  const step = useStep();
  const [window, setWindow] = useState<Window>("10");
  const count = step ? step.index + 1 : 0;
  const record = count ? log[count - 1] : undefined;
  const seen = seenAfter(window, count);
  const said = record ? verdict(window, record.offset) : "";
  const head = record ? `offset ${record.offset}: ${record.event_id}, received ${hhmm(record.received_at)}` : "nothing read yet";
  const content = record ? `${record.sensor_id}, measured ${hhmm(record.measured_at)}, ${record.temperature.toFixed(1)}` : "";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-2">
      <Segmented label="Window" variant="pills" value={window} onChange={(value) => setWindow(value as Window)} options={WINDOWS} />
      <svg viewBox={`0 0 ${WIDTH} 214`} className="mx-auto block w-full" role="img" aria-label={`${head}. ${content}. Remembered: ${seen.map(([id, at]) => `${id} first ${hhmm(at)}`).join(", ") || "nothing"}. ${said}`}>
        <text x={WIDTH / 2} y={14} textAnchor="middle" className={ink}>{head}</text>
        <text x={WIDTH / 2} y={30} textAnchor="middle" className={muted}>{content}</text>
        <text x={20} y={52} className={muted}>seen: remembered IDs</text>
        {seen.map(([id, at], i) => (
          <g key={id} data-seen="" transform={`translate(20 ${60 + i * 32})`}>
            <rect width={300} height={26} rx={6} className={record?.event_id === id ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
            <text x={10} y={17} className={ink}>{id}</text>
            <text x={290} y={17} textAnchor="end" className={ink}>{`first ${hhmm(at)}`}</text>
          </g>
        ))}
        {said && <text data-said="" x={WIDTH / 2} y={206} textAnchor="middle" className="fill-accent font-mono text-[11px] font-medium">{said}</text>}
      </svg>
    </div>
  );
}
