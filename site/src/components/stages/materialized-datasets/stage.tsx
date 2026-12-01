"use client";

// One day of rides, its change marks and its summary, top to bottom so it fits a phone. The part a step changes
// takes the accent; nothing moves.
import { useStep } from "@/player/provider";
import { MOMENTS, START, type Lit } from "./scenes";

const WIDTH = 340;
const HEIGHT = 330;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[12px]";

export function SummaryStage() {
  const step = useStep();
  const now = step ? MOMENTS[step.index] : START;
  const lit: Lit | undefined = step ? MOMENTS[step.index].lit : undefined;
  const marks = now.marks ? `${now.marks} waiting` : "none";
  const rule = now.rule === "day" ? "one mark a day" : "one mark a change";

  const box = (part: Lit, y: number, h: number) => (
    <rect x={8.5} y={y} width={WIDTH - 17} height={h} rx={12} className={`motion-safe:transition-colors motion-safe:duration-500 ${lit === part ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"}`} />
  );

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full" role="img" aria-label={`Day 03-03, ${rule}. Rides: ${now.base}. ${now.open ? `Not committed yet: ${now.open}. ` : ""}Change marks: ${marks}. Summary: ${now.summary}, ${now.verdict}.`}>
        <text x={12} y={16} className={muted}>day 03-03, {rule}</text>

        {box("base", 28, 52)}
        <text x={20} y={48} className={muted}>rides, committed</text>
        <text data-base="" x={20} y={68} className={ink}>{now.base}</text>

        {box("open", 90, 44)}
        <text x={20} y={108} className={muted}>still open</text>
        <text data-open="" x={20} y={124} className={ink}>{now.open ?? "nothing"}</text>

        {box("marks", 144, 52)}
        <text x={20} y={164} className={muted}>change marks, committed</text>
        <text data-marks="" x={20} y={184} className={ink}>{marks}</text>

        {box("summary", 206, 76)}
        <text x={20} y={226} className={muted}>summary the screen reads</text>
        <text data-summary="" x={20} y={247} className={ink}>{now.summary}</text>
        <text x={20} y={270} className={muted}>as of <tspan data-asof="">{now.asOf}</tspan></text>

        <text x={WIDTH / 2} y={310} textAnchor="middle" className={now.verdict === "matches" ? ink : "fill-accent font-mono text-[12px] font-medium"}>
          <tspan data-verdict="">{now.verdict}</tspan>
        </text>
      </svg>
    </div>
  );
}
