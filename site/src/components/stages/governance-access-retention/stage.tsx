"use client";

// The u42 delete through the clocks: the request, the current tables and each layer that keeps an old copy.
// Plain boxes: no connector. A box whose value changed at this step carries the accent border (SA-5).
import { useEffect, useRef } from "react";
import { BrandIcon, type ArchIconName } from "@/components/icons/brand-icon";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, type Frame } from "./scenes";

const BOXES: readonly { key: Exclude<keyof Frame, "when">; icon: ArchIconName; title: string }[] = [
  { key: "request", icon: "person", title: "Rider's deletion request" },
  { key: "tables", icon: "iceberg", title: "Current rides and riders" },
  { key: "snapshot", icon: "iceberg", title: "Old snapshots" },
  { key: "versions", icon: "s3", title: "Old file versions in S3" },
  { key: "raw", icon: "s3", title: "Raw files" },
];

export function ClocksStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const before = FRAMES[Math.max(0, at - 1)];
  const root = useRef<HTMLDivElement>(null);
  // On a phone the step bar sticks over the lower boxes: bring the changed one into view.
  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div ref={root} className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2 font-mono text-mono-sm">
      <div className="flex items-center justify-between gap-2">
        <span data-when="" className="text-muted-foreground">{frame.when}</span>
        <Simulated />
      </div>
      <ul className="m-0! flex list-none flex-col gap-2 p-0!">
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
