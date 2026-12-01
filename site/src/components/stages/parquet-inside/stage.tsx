"use client";

// The six row groups of one file. The filter is the player's step, the file is a picker. A selected group is lit;
// one left out stays, dimmed, with its range still readable.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStep } from "@/player/provider";
import { FILES, groupsOf, STEPS, whyOf, type File } from "./scenes";

const WIDTH = 340;
const [TOP, CELL_W, CELL_H, GAP] = [46, 164, 56, 8];
const HEIGHT = TOP + 3 * CELL_H + 2 * GAP + 30;

export function RowGroupStage() {
  const step = useStep();
  const [file, setFile] = useState<File>("day_order");
  const asked = step ? STEPS[step.index] : null;
  const groups = groupsOf(file, asked?.filter);
  const title = FILES.find((f) => f.value === file)!.title;
  const filter = asked ? `Filter: ${asked.said}` : "Filter: none yet";
  const selected = groups.filter((g) => g.selected).map((g) => g.number);
  const why = whyOf(file, asked?.filter);
  const count = asked ? `selects ${selected.length} of 6 row groups` : "600 rides, 6 row groups of 100";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="Which file" variant="pills" value={file} onChange={(v) => setFile(v as File)} options={FILES.map(({ value, label }) => ({ value, label }))} />
      {/* Two lines held on every step, so the cards and controls do not jump. */}
      <p data-why className="min-h-10 text-center text-sm text-muted-foreground">{why}</p>
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${title}. ${filter}. ${count}${selected.length ? `: ${selected.join(", ")}` : ""}. ${groups.map((g) => `Group ${g.number}: ${g.range}`).join(". ")}.`}>
        <text x={4} y={16} className="fill-ink font-mono text-[11px]">{title}</text>
        <text x={4} y={34} className="fill-muted-foreground font-mono text-[11px]">{filter}</text>
        {groups.map((g, i) => {
          const x = 2 + (i % 2) * (CELL_W + GAP);
          const y = TOP + Math.floor(i / 2) * (CELL_H + GAP);
          return (
            <g key={g.number} data-group={g.number} data-read={g.selected ? "" : undefined}>
              <g className="motion-safe:transition-opacity motion-safe:duration-500" opacity={asked && !g.selected ? 0.28 : 1}>
                <rect x={x} y={y} width={CELL_W} height={CELL_H} rx={6} className={g.selected ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={x + 8} y={y + 18} className="fill-ink font-mono text-[11px] font-semibold">Group {g.number}</text>
              </g>
              {/* Outside the dimmed group: the range is why a group is left out, so it stays readable. */}
              <text data-range x={x + 8} y={y + 36} className="fill-ink font-mono text-[11px]">{g.range}</text>
              {asked && <text x={x + 8} y={y + 50} className="fill-muted-foreground font-mono text-[10px]">{g.selected ? "selected" : "left out"}</text>}
            </g>
          );
        })}
        <text data-count x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-ink font-mono text-[12px]">{count}</text>
      </svg>
    </div>
  );
}
