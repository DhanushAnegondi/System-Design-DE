"use client";

// Three rides laid out record by record or column by column. Each outlined line is a run of values kept together;
// the player asks a question and the values it needs light up.
import { useState } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { Simulated } from "@/components/proto/readouts/simulated";
import { useStep } from "@/player/provider";
import { COLUMNS, FARES, lines, STEPS, wanted, type Layout, type Question } from "./scenes";

const WIDTH = 340;
// A fixed height for both layouts, so the controls under the stage hold still.
const HEIGHT = 196;
const LABEL: Record<Layout, number> = { row: 54, column: 62 };
const LINE: Record<Layout, number> = { row: 36, column: 31 };
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

export function LayoutStage() {
  const step = useStep();
  const [layout, setLayout] = useState<Layout>("row");
  const question: Question = step ? STEPS[step.index].question : "none";
  const shown = lines(layout);
  const hits = shown.map((line) => line.cells.filter((c) => wanted(question, c)).length);
  const values = hits.reduce((a, b) => a + b, 0);
  const runs = hits.filter(Boolean).length;
  const touched = values ? `${values} values, in ${runs} ${runs === 1 ? "line" : "lines"}${question === "sum" ? `: ${FARES}` : ""}` : "nothing asked yet";
  const left = LABEL[layout];
  const top = layout === "row" ? 22 : 6;
  const wide = (WIDTH - left) / shown[0].cells.length;

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <Segmented label="How the rides are stored" variant="pills" value={layout} onChange={(v) => setLayout(v as Layout)} options={[{ value: "row", label: "By row" }, { value: "column", label: "By column" }]} />
      <Simulated />
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        role="img"
        aria-label={`Three rides stored by ${layout}. ${shown.map((line) => `${line.name}: ${line.cells.map((c) => c.value).join(", ")}`).join(". ")}. ${touched}.`}
      >
        {layout === "row" && COLUMNS.map((name, c) => <text key={name} x={left + c * wide + wide / 2} y={14} textAnchor="middle" className={muted}>{name}</text>)}
        {shown.map((line, l) => {
          const y = top + l * LINE[layout];
          const height = LINE[layout] - 7;
          return (
            <g data-line key={`${layout}-${line.name}`}>
              <text x={1} y={y + height / 2 + 4} className={muted}>{line.name}</text>
              <rect x={left} y={y} width={WIDTH - left - 0.5} height={height} rx={6} className="fill-plate stroke-edge" />
              {line.cells.map((c, i) => {
                const lit = wanted(question, c);
                return (
                  <g data-lit={lit ? "" : undefined} key={`${c.ride}-${c.column}`}>
                    <rect x={left + i * wide + 2} y={y + 2} width={wide - 4} height={height - 4} rx={4} className={`motion-safe:transition-colors motion-safe:duration-500 ${lit ? "fill-(--accent-tint) stroke-accent" : "fill-transparent"}`} />
                    <text data-value x={left + i * wide + wide / 2} y={y + height / 2 + 4} textAnchor="middle" className={ink}>{c.value}</text>
                  </g>
                );
              })}
            </g>
          );
        })}
        <text data-touched x={WIDTH / 2} y={HEIGHT - 6} textAnchor="middle" className="fill-ink font-mono text-[13px]">{touched}</text>
      </svg>
    </div>
  );
}
