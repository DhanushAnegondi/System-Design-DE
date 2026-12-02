"use client";

// The batch as a list, one line a row: what is odd about it, and what the chosen way did with it.
// The line the step is about is lit; the rest stay, dimmed.
import { useStep } from "@/player/provider";
import { BATCH, MOMENTS, START } from "./scenes";

const WIDTH = 340;
const [TOP, LINE] = [46, 24];
// Two blocks of five rows, so the eye can hold them.
const GAP = 8;
const HEIGHT = TOP + BATCH.length * LINE + GAP + 54;

export function BatchStage() {
  const step = useStep();
  const moment = step ? MOMENTS[step.index] : null;
  const { outcomes, rides, rejects, tally } = moment ?? START;
  // Which lines the step is about: the one that stops the insert, those just stored, those just set aside.
  const lit = (i: number) => {
    if (!step || step.index === 1 || step.index === 4) return true;
    const said = outcomes[i];
    if (step.index === 0) return said.endsWith("stops");
    return step.index === 2 ? said !== "waiting" : said.startsWith("rejected");
  };

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        role="img"
        aria-label={`Batch of ten rows. ${BATCH.map((r, i) => `Row ${i + 1}, ${r.ride}, ${r.what}: ${outcomes[i]}`).join(". ")}. ${tally}.`}
      >
        <text x={4} y={16} className="fill-ink font-mono text-[11px]">Batch b1: ten rows</text>
        <text x={4} y={34} className="fill-muted-foreground font-mono text-[11px]">row, ride, what is in it</text>
        <text x={WIDTH - 4} y={34} textAnchor="end" className="fill-muted-foreground font-mono text-[11px]">result</text>
        {BATCH.map((r, i) => {
          const on = lit(i);
          const y = TOP + i * LINE + (i < 5 ? 0 : GAP);
          return (
            <g key={i} className="motion-safe:transition-opacity motion-safe:duration-500" opacity={on ? 1 : 0.28}>
              <rect x={0.5} y={y} width={WIDTH - 1} height={LINE - 3} rx={6} className={on && step ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
              <text x={8} y={y + 14.5} className="fill-ink font-mono text-[11px]">{i + 1}</text>
              <text x={28} y={y + 14.5} className="fill-ink font-mono text-[11px]">{r.ride}</text>
              <text x={66} y={y + 14.5} className="fill-muted-foreground font-mono text-[11px]">{r.what}</text>
              <text data-outcome x={WIDTH - 8} y={y + 14.5} textAnchor="end" className="fill-ink font-mono text-[11px]">{outcomes[i]}</text>
            </g>
          );
        })}
        <text data-rides x={4} y={HEIGHT - 30} className="fill-ink font-mono text-[12px]">{`rides table: ${rides}`}</text>
        <text data-rejects x={WIDTH - 4} y={HEIGHT - 30} textAnchor="end" className="fill-ink font-mono text-[12px]">{`rejects table: ${rejects}`}</text>
        <text data-tally x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-ink font-mono text-[12px]">{tally}</text>
      </svg>
    </div>
  );
}
