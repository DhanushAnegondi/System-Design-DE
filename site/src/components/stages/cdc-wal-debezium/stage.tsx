"use client";

// What the app did, what the stream returns and the current table, one under the other. One drawing for desk and phone.
import { threadPath } from "@/components/proto/thread/geometry";
import { useStep } from "@/player/provider";
import "./stage.css";
import { Simulated } from "@/components/proto/readouts/simulated";

export type Moment = { source: string[]; stream: string[]; current: string[]; history: number; bookmark: string };

const ROW = 22;
type BlockProps = { name: string; y: number; head: string; rows: string[]; slots: number; empty: string; on: boolean };

function Block({ name, y, head, rows, slots, empty, on }: BlockProps) {
  return (
    <g data-block={name} data-on={on || undefined}>
      <rect className="box" x={0} y={y} width={340} height={30 + slots * ROW} rx={8} />
      <text x={10} y={y + 19} className="head">{head}</text>
      {rows.map((row, i) => (
        <text key={`${i}-${row}`} data-row x={10} y={y + 42 + i * ROW}>{row}</text>
      ))}
      {rows.length === 0 && <text className="empty" x={10} y={y + 42}>{empty}</text>}
    </g>
  );
}

const down = (y: number) => <path d={threadPath({ x: 170, y }, { x: 170, y: y + 26 }, 170, "y")} />;

export function CdcStage({ moments }: { moments: Moment[] }) {
  const current = useStep();
  const step = current ? current.index + 1 : 0;
  const now = moments[step];
  const label = `Stream returns: ${now.stream.join("; ") || "nothing"}. Current table: ${now.current.join("; ") || "empty"}.`;

  return (
    <div className="cdc-stage">
      <Simulated />
      <p className="legend">We invoke the procedure manually at the shown times, with the scheduled task suspended. The three initial rows all have changed_at 09:00.</p>
      <svg viewBox="-1 -1 342 416" role="img" aria-label={label}>
        <Block name="source" y={0} head="raw.orders, the source table" rows={now.source} slots={5} empty="" on={step === 2} />
        {down(140)}
        <Block name="stream" y={166} head="stream returns" rows={now.stream} slots={4} on={step === 3}
          empty={step === 2 ? "not asked yet" : "no records"} />
        <text data-bookmark x={330} y={185} textAnchor="end">{now.bookmark}</text>
        {down(284)}
        <Block name="current" y={310} head="orders_current" rows={now.current} slots={3} empty="empty" on={step === 1 || step === 4} />
        <text data-history x={330} y={329} textAnchor="end">orders_history: {now.history} rows</text>
      </svg>
      <p className="legend">Tinted: the part this step is about.</p>
    </div>
  );
}
