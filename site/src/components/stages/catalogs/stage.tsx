"use client";

// Two writers on one version: the table's pointer, what each job has done and the deletion request.
// Plain boxes: no connector. A box whose value changed at this step carries the accent border (SA-5).
import { useEffect, useRef } from "react";
import { BrandIcon, type ArchIconName } from "@/components/icons/brand-icon";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, type Frame } from "./scenes";

const BOXES: readonly { key: keyof Frame; icon: ArchIconName; title: string }[] = [
  { key: "pointer", icon: "glue", title: "Catalog pointer for rides" },
  { key: "load", icon: "job", title: "Load job" },
  { key: "delete", icon: "job", title: "Delete job" },
  { key: "request", icon: "person", title: "Rider's deletion request" },
];

export function RaceStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const before = FRAMES[Math.max(0, at - 1)];
  const root = useRef<HTMLUListElement>(null);
  // On a phone the step bar sticks over the lower boxes: bring the changed one into view.
  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <ul ref={root} className="m-0! flex list-none flex-col gap-2 p-0! font-mono text-mono-sm">
        {BOXES.map((b) => {
          const changed = at > 0 && frame[b.key] !== before[b.key];
          return (
            <li
              key={b.key}
              data-box={b.key}
              {...(changed ? { "data-changed": "" } : {})}
              className={`m-0! flex min-h-[3.75rem] scroll-mb-44 scroll-mt-24 items-start gap-3 rounded-md border bg-plate p-2 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent" : "border-edge"}`}
            >
              <BrandIcon name={b.icon} size={24} />
              <span className="flex min-w-0 flex-col">
                <span className="text-muted-foreground">{b.title}</span>
                <span data-value={b.key} className="text-ink">{frame[b.key]}</span>
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
