"use client";

import { useStep } from "@/player/provider";
import { emptyGrid, ms, quantiles, STEPS, toy, upperDigest, whole } from "./scenes";

type Moment = (typeof STEPS)[number];
const ink = "fill-ink font-mono text-[12px]";
const muted = "fill-muted-foreground font-mono text-[11px]";
const accent = "fill-accent font-mono text-[12px] font-semibold";
const xCell = (col: number) => 38 + 37 * col;

function Grid({ moment }: { moment?: Moment }) {
  const frame = moment?.frame;
  const rain = moment?.mode === "rain";
  const columns = rain ? toy.rain_columns : frame?.columns;
  return (
    <>
      <text x={14} y={22} className={ink}>{rain ? "Read #rain across the rows" : frame ? `+1 to four counters for ${frame.tag}` : `${toy.n} hashtag events to count`}</text>
      {emptyGrid[0].map((_, col) => (
        <text key={col} x={xCell(col) + 16} y={47} textAnchor="middle" className={muted}>{col}</text>
      ))}
      {(frame?.grid ?? emptyGrid).map((row, r) => (
        <g key={r}>
          <text x={14} y={74 + r * 35} className={muted}>{r + 1}</text>
          {row.map((count, col) => {
            const active = columns?.[r] === col;
            return (
              <g key={col} data-cell={count} data-active={active}>
                <rect x={xCell(col)} y={55 + r * 35} width={32} height={28} rx={4}
                  className={active ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
                <text x={xCell(col) + 16} y={74 + r * 35} textAnchor="middle" className={active ? accent : ink}>{count}</text>
              </g>
            );
          })}
        </g>
      ))}
      {rain && frame && (
        <text x={14} y={218} className={ink} data-rain>
          {`min(${frame.rain.join(", ")}) = ${Math.min(...frame.rain)} · exact ${frame.rain_exact}`}
        </text>
      )}
    </>
  );
}

function Heap() {
  return (
    <>
      <text x={14} y={24} className={ink}>Three places in the heap</text>
      <text x={48} y={60} className={muted}>Exact count</text>
      <text x={174} y={60} className={muted}>Heap · sketch count</text>
      {toy.heap.map(([count, tag], i) => (
        <g key={tag}>
          <rect x={14} y={73 + 46 * i} width={312} height={36} rx={5} className="fill-plate stroke-edge" />
          <text x={24} y={95 + i * 46} className={muted}>{i + 1}</text>
          <text x={48} y={95 + i * 46} className={ink} data-exact>{`${toy.exact[i][0]} · ${toy.exact[i][1]}`}</text>
          <text x={174} y={95 + i * 46} className={i === 0 ? accent : ink} data-heap>{`${tag} · ${count}`}</text>
        </g>
      ))}
    </>
  );
}

function Centroids({ merged }: { merged: boolean }) {
  return (
    <>
      <text x={14} y={24} className={ink}>Mean latency in ms × weight</text>
      {toy.digests.slice(0, merged ? 3 : 2).map((centroids, i) => (
        <g key={i}>
          <text x={14} y={53 + i * 58} className={muted}>{["Partition A", "Partition B", "Merged"][i]}</text>
          {centroids.map(([value, weight], j) => (
            <g key={j}>
              <rect x={14 + j * 52} y={61 + i * 58} width={49} height={33} rx={4}
                className={j === 0 ? "fill-(--accent-tint) stroke-accent" : "fill-plate stroke-edge"} />
              <text data-centroid x={38.5 + j * 52} y={75 + i * 58} textAnchor="middle" className={ink}>
                {ms(value)}
              </text>
              <text x={38.5 + j * 52} y={89 + i * 58} textAnchor="middle" className={muted}>{`×${weight}`}</text>
            </g>
          ))}
        </g>
      ))}
    </>
  );
}

function Latency() {
  const methods = [
    { label: "Exact", value: upperDigest.exact },
    { label: "Merged digest", value: upperDigest.estimate },
    { label: "Average local p99s", value: quantiles.average },
  ];
  return (
    <>
      <text x={14} y={24} className={ink}>{`p99 of ${whole(quantiles.sizes[0] + quantiles.sizes[1])} latencies`}</text>
      {methods.map(({ label, value }, i) => (
        <g key={label} data-latency={value}>
          <text x={14} y={58 + i * 52} className={ink}>{label}</text>
          <text x={326} y={58 + i * 52} textAnchor="end" className={ink}>{`${value} ms`}</text>
          <rect x={14} y={66 + i * 52} width={312 * value / upperDigest.exact} height={12} rx={4}
            className={i === 1 ? "fill-accent" : "fill-plate stroke-edge"} />
        </g>
      ))}
    </>
  );
}

export function SummaryStage() {
  const step = useStep();
  const moment = step ? STEPS[step.index] : undefined;
  return (
    <div className="mx-auto w-full max-w-[30rem]">
      <svg viewBox="0 0 340 234" className="block w-full" role="img"
        aria-label={moment?.text ?? "Four empty rows of eight count-min counters."}>
        {moment?.mode === "heap" ? <Heap /> :
          moment?.mode === "p99" ? <Latency /> :
          moment?.mode === "centroids" || moment?.mode === "merge" ? <Centroids merged={moment.mode === "merge"} /> :
          <Grid moment={moment} />}
      </svg>
    </div>
  );
}
