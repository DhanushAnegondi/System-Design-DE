"use client";

// One shared warehouse against two pools, minute by minute. Plain boxes: no connector. A box whose value changed
// carries the accent (SA-5).
import { useEffect, useRef } from "react";
import { BrandIcon, type ArchIconName } from "@/components/icons/brand-icon";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { WALK } from "./rules";
import { FRAMES, type Frame } from "./scenes";

const GROUPS: readonly { title: string; boxes: readonly { key: keyof Frame; icon: ArchIconName; label: string }[] }[] = [
  {
    title: "One pool: dashboard and scan share a warehouse",
    boxes: [
      { key: "running", icon: "snowflake", label: "Running" },
      { key: "waiting", icon: "snowflake", label: "Waiting" },
    ],
  },
  {
    title: "Two pools: the scan has its own compute",
    boxes: [
      { key: "warehouse", icon: "snowflake", label: "Dashboard warehouse" },
      { key: "athena", icon: "athena", label: "Athena workgroup" },
    ],
  },
];

export function QueueStage() {
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[at];
  const before = FRAMES[Math.max(0, at - 1)];
  const note = useRef<HTMLParagraphElement>(null);
  // On a phone the step bar sticks over the lower part of the stage: bring the last line, with the boxes above it, into view.
  useEffect(() => {
    if (at > 0) note.current?.scrollIntoView?.({ block: "nearest" });
  }, [at]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2 font-mono text-mono-sm">
      <div className="flex items-center justify-between gap-2">
        <span data-when="" className="text-muted-foreground">{frame.when}</span>
        <Simulated />
      </div>
      {GROUPS.map((group) => (
        <div key={group.title} className="flex flex-col gap-1">
          <p className="m-0! text-muted-foreground">{group.title}</p>
          <ul className="m-0! flex list-none flex-col gap-1 p-0!">
            {group.boxes.map(({ key, icon, label }) => {
              const changed = at > 0 && frame[key] !== before[key];
              return (
                <li
                  key={key}
                  data-box={key}
                  {...(changed ? { "data-changed": "" } : {})}
                  className={`m-0! flex min-h-[3.75rem] scroll-mb-44 scroll-mt-24 items-center gap-3 rounded-md border bg-plate px-3 py-1 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent text-ink" : at === 0 ? "border-edge text-muted-foreground opacity-30" : "border-edge text-ink"}`}
                >
                  <BrandIcon name={icon} size={24} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-muted-foreground">{label}</span>
                    <span data-value={key}>{frame[key]}</span>
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      <p ref={note} className="m-0! scroll-mb-44 text-muted-foreground">
        Assumed: the dashboard sends {WALK.perMinute} queries a minute of {WALK.seconds} seconds each, evenly, and each counts as one statement. The warehouse has a concurrency level of {WALK.level}. The long scan runs for {WALK.scanMinutes} minutes and leaves room for only {WALK.besideScan} dashboard queries beside it. Queued queries start first come, first served.
      </p>
    </div>
  );
}
