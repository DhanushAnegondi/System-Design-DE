"use client";

// One batch's profile beside what is allowed. A failing line is lit; the verdict and what readers see sit under it.
import { useStep } from "@/player/provider";
import { START, STEPS } from "./scenes";

const WIDTH = 340;
const [TOP, LINE] = [52, 30];
const HEIGHT = TOP + 4 * LINE + 56;

export function ProfileStage() {
  const step = useStep();
  const moment = step ? STEPS[step.index].moment : START;
  const { batch, checks, verdict, seen } = moment;
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="block w-full"
        role="img"
        aria-label={`${batch}. ${checks.map((c) => `${c.name}: ${c.value}, allowed ${c.allowed}${c.mark && `, ${c.mark}`}`).join(". ")}. ${verdict}. Readers see ${seen} rides.`}
      >
        <text data-batch x={4} y={16} className="fill-ink font-mono text-[12px]">{batch}</text>
        <text x={8} y={40} className="fill-muted-foreground font-mono text-[11px]">check</text>
        <text x={166} y={40} textAnchor="end" className="fill-muted-foreground font-mono text-[11px]">this file</text>
        <text x={180} y={40} className="fill-muted-foreground font-mono text-[11px]">allowed</text>
        {checks.map((c, i) => {
          const y = TOP + i * LINE;
          const failed = c.mark === "fails";
          return (
            <g data-check key={c.name}>
              <rect x={0.5} y={y} width={WIDTH - 1} height={LINE - 5} rx={6} className={`motion-safe:transition-colors motion-safe:duration-500 ${failed ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"}`} />
              <text x={8} y={y + 16.5} className="fill-ink font-mono text-[11px]">{c.name}</text>
              <text x={166} y={y + 16.5} textAnchor="end" className="fill-ink font-mono text-[11px]">{c.value}</text>
              <text x={180} y={y + 16.5} className="fill-muted-foreground font-mono text-[11px]">{c.allowed}</text>
              <text x={WIDTH - 8} y={y + 16.5} textAnchor="end" className="fill-ink font-mono text-[11px]">{c.mark}</text>
            </g>
          );
        })}
        <text data-verdict x={WIDTH / 2} y={HEIGHT - 28} textAnchor="middle" className="fill-ink font-mono text-[13px]">{verdict}</text>
        <text data-seen x={WIDTH / 2} y={HEIGHT - 8} textAnchor="middle" className="fill-ink font-mono text-[12px]">{`readers see ${seen} rides`}</text>
      </svg>
    </div>
  );
}
