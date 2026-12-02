"use client";

// One ride day, layer by layer: what storage holds, what the orchestrator records, what the job does, where the
// catalog points and what the analyst sees. Plain boxes: no connector. A box whose value changed carries the accent (SA-5).
import { useEffect, useRef } from "react";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, type Frame } from "./scenes";

const BOXES: readonly { key: keyof Frame; title: string }[] = [
  { key: "storage", title: "Storage: input list for the day" },
  { key: "task", title: "Orchestrator and alerts" },
  { key: "compute", title: "Compute: the job" },
  { key: "table", title: "Catalog: current table" },
  { key: "dash", title: "Dashboard for 2026-11-20" },
];

export function LayersStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const before = FRAMES[Math.max(0, at - 1)];
  const root = useRef<HTMLDivElement>(null);
  // On a phone the step bar sticks over the lower lines: bring the crash note, else the last changed box, into view.
  useEffect(() => {
    if (at === 0) return;
    const target = FRAMES[at].crash ? root.current?.querySelector("[data-crash]") : [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1);
    target?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div ref={root} className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2 font-mono text-mono-sm">
      <div className="flex items-center justify-between gap-2">
        <span data-when="" className="text-muted-foreground">{frame.when}</span>
        <Simulated />
      </div>
      <ul className="m-0! flex list-none flex-col gap-1 p-0!">
        {BOXES.map(({ key, title }) => {
          const changed = at > 0 && frame[key] !== before[key];
          return (
            <li
              key={key}
              data-box={key}
              {...(changed ? { "data-changed": "" } : {})}
              className={`m-0! flex min-h-[3.75rem] scroll-mt-24 scroll-mb-44 flex-col justify-center rounded-md border bg-plate px-3 py-1 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent text-ink" : at === 0 ? "border-edge text-muted-foreground opacity-30" : "border-edge text-ink"}`}
            >
              <span className="text-muted-foreground">{title}</span>
              <span data-value={key}>{frame[key]}</span>
            </li>
          );
        })}
      </ul>
      <p data-crash="" className="m-0! min-h-[4.5rem] scroll-mb-44 text-muted-foreground">{frame.crash}</p>
    </div>
  );
}
