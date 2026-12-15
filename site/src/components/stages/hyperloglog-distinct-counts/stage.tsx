"use client";

// The open being added on top: its hash bits, the first four lit as the register, the run up to the first 1 lit as
// the rank. Under it three strips of 16 registers: Monday, Tuesday, and both merged. One register or strip is lit
// at a time; the formula line takes the open's place once a day is whole. Nothing moves at rest.
import { useStep } from "@/player/provider";
import { M, P, START, STEPS, whole, type Moment } from "./scenes";

const WIDTH = 340;
const CELL = 20;
const LEFT = (WIDTH - M * CELL) / 2;
const STRIP = [96, 146, 196] as const; // top of each strip's cells
const HEIGHT = 232;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

function Bits({ hash, rank }: { hash: string; rank: number }) {
  // The register bits, the rank's run of zeros and its 1, then a few more bits.
  const [register, run, rest] = [hash.slice(0, P), hash.slice(P, P + rank), hash.slice(P + rank, 20)];
  return (
    <text data-bits x={8} y={44} className="font-mono text-[13px]">
      <tspan className="fill-accent font-semibold">{register}</tspan>
      <tspan dx={6} className="fill-ink font-semibold underline">{run}</tspan>
      <tspan className="fill-muted-foreground">{`${rest}…`}</tspan>
    </text>
  );
}

function Top({ moment }: { moment: Moment }) {
  const { add, head, sum } = moment;
  if (add) {
    const change = add.after === add.before ? `register ${add.register} stays ${add.after}` : `register ${add.register}: ${add.before} → ${add.after}`;
    return (
      <g data-top>
        <text x={8} y={20} className={ink}>{`${add.value} opens the app`}</text>
        <Bits hash={add.hash} rank={add.rank} />
        <text data-change x={8} y={66} className={ink}>{`register ${add.register}, rank ${add.rank}; ${change}`}</text>
      </g>
    );
  }
  return (
    <g data-top>
      <text x={8} y={20} className={muted}>{head}</text>
      {sum.map((line, i) => (
        <text key={line} data-sum x={8} y={42 + i * 20} className={ink}>{line}</text>
      ))}
    </g>
  );
}

export function HllStage() {
  const step = useStep();
  const moment = step ? STEPS[step.index].moment : START;
  const said = moment.strips
    .filter((s) => s.registers)
    .map((s) => `${s.label}: ${s.registers!.join(" ")}${s.estimate ? `, estimate ${whole(s.estimate.estimate)}, exact ${s.exact}` : ""}`)
    .join(". ");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${moment.add ? `${moment.add.value}: register ${moment.add.register}, rank ${moment.add.rank}. ` : ""}${moment.sum.length ? `${moment.sum.join(", ")}. ` : ""}${said}.`}>
        <Top moment={moment} />
        {Array.from({ length: M }, (_, i) => (
          <text key={i} x={LEFT + i * CELL + CELL / 2} y={STRIP[0] - 18} textAnchor="middle" className={muted}>{i}</text>
        ))}
        {moment.strips.map((strip, s) => {
          const lit = moment.focus.strip === s;
          return (
            <g key={strip.label} data-strip={strip.label}>
              <text x={LEFT} y={STRIP[s] - 4} className={lit ? ink : muted}>{strip.label}</text>
              {strip.estimate && (
                <text data-estimate x={WIDTH - LEFT} y={STRIP[s] - 4} textAnchor="end" className={lit ? ink : muted}>{`≈ ${whole(strip.estimate.estimate)}, exact ${strip.exact}`}</text>
              )}
              {Array.from({ length: M }, (_, i) => {
                const value = strip.registers?.[i];
                const hot = lit && (moment.focus.register === undefined ? !!strip.registers : moment.focus.register === i);
                return (
                  <g key={i} data-register={value ?? ""}>
                    <rect
                      x={LEFT + i * CELL + 1} y={STRIP[s]} width={CELL - 2} height={24} rx={4}
                      className={`motion-safe:transition-colors motion-safe:duration-500 ${hot && moment.focus.register !== undefined ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"}`}
                    />
                    <text x={LEFT + i * CELL + CELL / 2} y={STRIP[s] + 16} textAnchor="middle" className={value ? ink : muted}>{value === undefined ? "" : value}</text>
                  </g>
                );
              })}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
