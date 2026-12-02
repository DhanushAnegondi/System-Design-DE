"use client";

// One night's batch b-0129 across the landing folder, the raw tables, the build schema and two readers: one of the live
// schema when the build is cloned and swapped, one of the same build written in place. Plain boxes: no connector.
// A box whose value changed at this step carries the accent border (SA-5).
import { useEffect, useRef, useState } from "react";
import { BrandIcon, type ArchIconName } from "@/components/icons/brand-icon";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { FRAMES, type Frame, type Night } from "./scenes";

const BOXES: readonly { key: keyof Frame; icon: ArchIconName; title: string }[] = [
  { key: "files", icon: "s3", title: "Landing folder on S3" },
  { key: "raw", icon: "snowflake", title: "Raw tables and batch_log" },
  { key: "build", icon: "dbt", title: "Build schema analytics_next" },
  { key: "swap", icon: "web", title: "A reader of analytics, clone and swap" },
  { key: "place", icon: "web", title: "A reader of the same night built in place" },
];

export function BatchStage() {
  const [night, setNight] = useState<Night>("pass");
  const step = useStep();
  const at = step ? step.index + 1 : 0;
  const frame = FRAMES[night][at];
  const before = FRAMES[night][Math.max(0, at - 1)];
  const root = useRef<HTMLUListElement>(null);
  // On a phone the step bar sticks over the lower boxes: bring the last changed one into view above it. From lg the
  // page's scroll-padding already clears the header, so no top margin of the box's own (it doubled it and moved Next).
  useEffect(() => {
    if (at > 0) [...(root.current?.querySelectorAll("[data-changed]") ?? [])].at(-1)?.scrollIntoView?.({ block: "nearest" });
  }, [at, night]);
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <div className="flex justify-center">
        <Simulated />
      </div>
      <div className="flex justify-center">
        <Segmented
          label="Which night"
          variant="pills"
          value={night}
          onChange={(v) => setNight(v as Night)}
          options={[{ value: "pass", label: "Tests pass" }, { value: "fail", label: "A revenue test fails" }]}
        />
      </div>
      <ul ref={root} className="m-0! flex list-none flex-col gap-2 p-0! font-mono text-mono-sm">
        {BOXES.map((b) => {
          const changed = at > 0 && frame[b.key] !== before[b.key];
          return (
            <li
              key={b.key}
              data-box={b.key}
              {...(changed ? { "data-changed": "" } : {})}
              className={`m-0! flex min-h-[5.5rem] sm:min-h-[4.5rem] scroll-mb-44 sm:scroll-mb-34! scroll-mt-24 lg:scroll-mt-0 items-start gap-3 rounded-md border bg-plate p-2 motion-safe:transition-colors motion-safe:duration-500 ${changed ? "border-accent" : "border-edge"}`}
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
