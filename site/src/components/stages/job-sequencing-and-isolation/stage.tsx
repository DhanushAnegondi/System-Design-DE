"use client";

// Five steps from top to bottom. One fails; the rerun marker travels to where the work starts again: back to the
// top for one task, or one stored result down into the failed step for five tasks. That trip is the only movement.
import { useState, type CSSProperties } from "react";
import { Segmented } from "@/components/proto/controls/segmented";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { Simulated } from "@/components/proto/readouts/simulated";
import { usePlayer, useStep } from "@/player/provider";
import { failure, minutes, MOMENTS, STEPS, type StepId } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";

const MOVE = 1300;
const WIDTH = 340;
const ROW = 44;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

type Design = "one" | "five";
type State = "waiting" | "done" | "failed" | "again" | "kept";

function stateOf(i: number, at: number, index: number, design: Design): State {
  if (index === 0 || (i > at && index < 3)) return "waiting";
  if (i > at) return "done";
  if (index === 1) return i === at ? "failed" : "done";
  if (design === "one") return "again";
  return i === at ? "again" : "kept";
}

export function SequenceStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const [design, setDesign] = useState<Design>("one");
  const [failAt, setFailAt] = useState<StepId>("totals");
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const at = STEPS.findIndex((s) => s.id === failAt);
  const run = failure(failAt)[design === "one" ? "one_task" : "five_tasks"];
  const states = STEPS.map((_, i) => stateOf(i, at, index, design));
  const word = (state: State, i: number) =>
    ({ waiting: "waiting", done: design === "five" ? STEPS[i].stores : "done", failed: i === 4 ? "sent, then failed" : "failed", again: "runs again", kept: `kept: ${STEPS[i].stores}` })[state];
  const cost = [
    `${run.repeated_minutes} minute${run.repeated_minutes === 1 ? "" : "s"} repeated`,
    `${run.emails} report email${run.emails === 1 ? "" : "s"}`,
    ...(design === "five" && failAt === "report" ? ["mail service refuses the repeated key"] : []),
  ];
  // The marker: one script goes back to the top; a single task takes the stored result before it.
  const from = design === "one" ? at : at - 1;
  const to = design === "one" ? 0 : at;
  const y = (i: number) => 4 + i * ROW;
  const marker = design === "one" ? "start over" : "read again";
  const said = index ? MOMENTS[index - 1].title : "Five steps ready";

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <div className="flex flex-wrap justify-center gap-2">
        <Segmented label="How the run is built" variant="pills" value={design} onChange={(v) => setDesign(v as Design)} options={[{ value: "one", label: "One task" }, { value: "five", label: "Five tasks" }]} />
        <Segmented label="Where it fails" variant="pills" value={failAt} onChange={(v) => setFailAt(v as StepId)} options={["load", "totals", "report"].map((id) => ({ value: id, label: `At ${id}` }))} />
      </div>
      <Simulated />
      <svg viewBox={`0 0 ${WIDTH} ${y(5) + 66}`} className="block w-full" role="img" data-moving={moving ? "" : undefined} aria-label={`${said}. ${STEPS.map((s, i) => `${s.id}: ${word(states[i], i)}`).join(", ")}.${index === 3 ? ` ${cost.join(", ")}.` : ""}`}>
        <g key={`${index}-${design}-${failAt}`}>
          {STEPS.map((s, i) => {
            const state = states[i];
            const live = state === "again" || state === "failed";
            return (
              <g key={s.id} data-step-row="" data-state={state} opacity={state === "waiting" && index > 0 ? 0.28 : 1}>
                <rect x={0.5} y={y(i) + 0.5} width={WIDTH - 1} height={ROW - 8} rx={10} className={live ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={10} y={y(i) + 22} className={ink}>{s.id}</text>
                <text x={66} y={y(i) + 22} className={muted}>{`${minutes(s.id)} min`}</text>
                <text x={WIDTH - 10} y={y(i) + 22} textAnchor="end" className={live ? ink : muted}>{word(state, i)}</text>
              </g>
            );
          })}
          {index === 2 && (
            <g
              className={moving ? "k-move" : undefined}
              transform={`translate(116 ${y(to) + 8})`}
              style={moving ? ({ "--from": `translate(116px, ${y(from) + 8}px)`, transform: `translate(116px, ${y(to) + 8}px)`, animationDuration: `${MOVE / speed}ms` } as CSSProperties) : undefined}
            >
              <rect width={76} height={20} rx={6} className="fill-plate stroke-accent" />
              <text x={38} y={14} textAnchor="middle" className={ink}>{marker}</text>
            </g>
          )}
          {index === 3 &&
            cost.map((line, i) => (
              <text key={line} data-cost="" x={WIDTH / 2} y={y(5) + 16 + i * 20} textAnchor="middle" className={`k-late ${ink}`}>{line}</text>
            ))}
        </g>
      </svg>
    </div>
  );
}
