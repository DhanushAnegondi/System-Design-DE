"use client";

// A change batch on top, station S1's versions in the middle, its five rides below. One drawing for desk and phone.
import { threadPath } from "@/components/proto/thread/geometry";
import { useStep } from "@/player/provider";
import "./stage.css";

export type Move = { movedOn: string; rides: [start: string, zone: string][] };

const ROW = 24;

export function HistoryStage({ move }: { move: Move }) {
  const current = useStep();
  const step = current ? current.index + 1 : 0;
  const closed = step >= 2;
  const versions = [`06-01 to ${closed ? move.movedOn : "open"}: Harbor`, ...(step >= 3 ? [`${move.movedOn} to open: Old Town`] : [])];
  const label = `Station S1 versions: ${versions.join("; ")}`;

  return (
    <div className="history-stage">
      <svg viewBox="-1 0 342 346" role="img" aria-label={label}>
        <g data-on={step === 1 || undefined} style={{ opacity: step ? 1 : 0 }}>
          <rect className="box" x={50} y={1} width={240} height={40} rx={8} />
          <text x={170} y={18} textAnchor="middle" className="head">change batch</text>
          <text x={170} y={33} textAnchor="middle">version 2: Old Town from {move.movedOn}</text>
          <path d={threadPath({ x: 170, y: 41 }, { x: 170, y: 70 }, 170, "y")} />
        </g>

        <text x={0} y={84} className="head">dim_station, station S1</text>
        {versions.map((text, i) => (
          <g key={i} data-version data-on={(step === 2 && i === 0) || (step === 3 && i === 1) || undefined}>
            <rect className="box" y={92 + i * (ROW + 6)} width={340} height={ROW} rx={6} />
            <text x={10} y={108 + i * (ROW + 6)}>{text}</text>
          </g>
        ))}

        <text x={0} y={186} className="head">July rides from S1</text>
        {move.rides.map(([start, zone], i) => {
          const found = step >= 4;
          return (
            <g key={start} data-ride data-on={found || undefined}>
              <rect className="box" y={194 + i * (ROW + 6)} width={340} height={ROW} rx={6} />
              <text x={10} y={210 + i * (ROW + 6)}>{start}</text>
              <text x={330} y={210 + i * (ROW + 6)} textAnchor="end">{found ? ` ${zone}` : " no key yet"}</text>
            </g>
          );
        })}
      </svg>
      <p className="legend">Tinted: active in this step.</p>
    </div>
  );
}
