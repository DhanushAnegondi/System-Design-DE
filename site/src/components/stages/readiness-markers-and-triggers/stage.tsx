"use client";

// The folder at one writer step, and what the chosen way of starting would do with it.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { capture, total } from "./scenes";

const CHOICES = [
  { value: "fixed", label: "Fixed time" },
  { value: "any", label: "Any file" },
  { value: "marker", label: "Marker" },
];

type Captured = (typeof capture.steps)[number];
const firstAny = capture.steps.find((s) => s.any_file !== null)!.any_file;

function said(way: string, now: Captured) {
  if (way === "fixed") return `If the clock fired now, it would read ${now.fixed_time} of ${total} rows.`;
  if (way === "any") return now.any_file === null ? "No file yet, so it keeps waiting." : `It starts at the first file and reads ${firstAny} of ${total} rows.`;
  if (now.marker.state === "ready") return `The marker matches every file, so it starts with ${(now.marker as { rows: number }).rows} rows.`;
  return now.files.some((f) => f.endsWith(".tmp")) ? "Only a temporary name is there, so it waits." : "No marker yet, so it waits.";
}

export function WriterStage() {
  const step = useStep();
  const [way, setWay] = useState("fixed");
  const now = capture.steps[step ? step.index + 1 : 0];
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[32rem] flex-col items-center gap-3">
      <Segmented label="How the job starts" variant="pills" value={way} onChange={setWay} options={CHOICES} />
      <div className="flex min-h-24 w-full flex-wrap content-start justify-center gap-2 rounded-md border border-edge bg-plate p-3 font-mono text-mono-sm">
        {now.files.length ? (
          now.files.map((file) => (
            <span key={file} data-file="" className={`h-fit rounded-sm border px-2 py-1 ${file.startsWith("_") ? "border-accent bg-(--accent-tint)" : "border-edge"}`}>{file}</span>
          ))
        ) : (
          <span className="text-muted-foreground">The folder is empty.</span>
        )}
      </div>
      <p data-said="" role="status" className="min-h-12 text-center text-body">{said(way, now)}</p>
      {way === "any" && <p className="text-center font-mono text-mono-sm text-muted-foreground">Our imitation of the folder rule, not Airflow.</p>}
    </div>
  );
}
