"use client";

// Pick a way of coping with the outage and see what happened at each 10-second tick of the simulation.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { capture } from "./scenes";

const CHOICES = [
  { value: "none", label: "No breaker" },
  { value: "retry", label: "Retry only" },
  { value: "breaker", label: "Breaker" },
];

export function Policies() {
  const [value, setValue] = useState<"none" | "retry" | "breaker">("breaker");
  const run = capture.a[value];
  // Retry only makes the same number of attempts in every failing tick.
  const attempts = run.failed / run.ticks.filter((x) => x.action === "failed").length;
  return (
    <div className="mt-4 min-w-0">
      <Segmented label="Which way to cope" variant="pills" value={value} onChange={(v) => setValue(v as typeof value)} options={CHOICES} />
      <ol aria-label="What happened at each tick" className="mt-3 grid grid-cols-5 gap-1 text-center font-mono text-mono-sm sm:grid-cols-10">
        {run.ticks.map((x) => (
          <li key={x.t} className={`rounded-sm border px-1 py-1 ${x.action === "failed" ? "border-accent bg-(--accent-tint) text-ink" : x.action === "refused" ? "border-edge text-muted-foreground" : "border-edge text-ink"}`}>
            <span className="block text-muted-foreground">{x.t} s</span>{" "}
            <span className="block">{x.action === "failed" && attempts > 1 ? `failed x${attempts}` : x.action}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
