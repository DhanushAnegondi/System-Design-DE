"use client";

// Three places: the key service, the memory of whichever job is working, and the storage. Keys and the file are
// chips; on a step, what crosses from one place to another travels there. That trip is the only movement.
import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { Simulated } from "@/components/proto/readouts/simulated";
import { usePlayer, useStep } from "@/player/provider";
import { chips, MOMENTS, type Chip, type Zone } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const ZONE_H = 96;
const ZONE_GAP = 14;
const CHIP_W = 156;
const TOP: Record<Zone, number> = { kms: 0, job: ZONE_H + ZONE_GAP, storage: 2 * (ZONE_H + ZONE_GAP) };
const ink = "fill-ink font-mono text-[11px]";

/** Two chips to a row, in the order the zone lists them. */
function place(list: Chip[]) {
  const seen: Record<Zone, number> = { kms: 0, job: 0, storage: 0 };
  return list.map((chip) => {
    const n = seen[chip.zone]++;
    return { ...chip, x: 10 + (n % 2) * (CHIP_W + 8), y: TOP[chip.zone] + 30 + Math.floor(n / 2) * 32 };
  });
}

export function EnvelopeStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const [allowed, setAllowed] = useState(true);
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const now = place(chips(index, allowed));
  const before = place(chips(Math.max(0, index - 1), allowed));
  const origin = (chip: (typeof now)[number]) => before.find((b) => b.zone === chip.from && b.label === chip.label) ?? { x: chip.x, y: TOP[chip.from!] + 30 };
  const names: Record<Zone, string> = { kms: "AWS KMS, the key service", job: index < 5 ? "Export job, in memory" : "Partner job, in memory", storage: "Amazon S3, stored objects" };
  const zones: Zone[] = ["kms", "job", "storage"];
  const said = index ? MOMENTS[index - 1].title : "One zone file ready";
  const holds = zones.map((zone) => `${names[zone]}: ${now.filter((c) => c.zone === zone).map((c) => c.label).join(", ") || "nothing"}`);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Partner's permission" variant="pills" value={allowed ? "allowed" : "withdrawn"} onChange={(v) => setAllowed(v === "allowed")} options={[{ value: "allowed", label: "Allowed" }, { value: "withdrawn", label: "Withdrawn" }]} />
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} ${TOP.storage + ZONE_H + 1}`} className="block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. ${holds.join(". ")}.`}>
        {zones.map((zone) => (
          <g key={zone}>
            <rect x={0.5} y={TOP[zone] + 0.5} width={WIDTH - 1} height={ZONE_H - 1} rx={10} className="fill-plate stroke-edge" />
            <text x={10} y={TOP[zone] + 19} className="fill-muted-foreground font-mono text-[11px]">{names[zone]}</text>
          </g>
        ))}
        <g key={`${index}-${allowed}`}>
          {now.map((chip) => {
            const travels = moving && chip.from;
            const from = travels ? origin(chip) : chip;
            const live = Boolean(chip.from) || chip.label === "refused";
            return (
              <g
                key={`${chip.zone}-${chip.label}`}
                data-zone={chip.zone}
                className={travels ? "k-move" : undefined}
                transform={`translate(${chip.x} ${chip.y})`}
                style={travels ? ({ "--from": `translate(${from.x}px, ${from.y}px)`, transform: `translate(${chip.x}px, ${chip.y}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
              >
                <rect width={CHIP_W} height={26} rx={6} className={live ? "fill-(--accent-tint) stroke-accent" : "fill-ground stroke-edge"} />
                <text x={CHIP_W / 2} y={17} textAnchor="middle" className={ink}>{chip.label}</text>
              </g>
            );
          })}
        </g>
      </svg>
    </div>
  );
}
