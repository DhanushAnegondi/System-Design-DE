"use client";

// One card's rows on a time line: a dot at each row's event time with its value, joined to a square at the moment
// the row reached the online store. The payment is an upright line, labelled above the event lane. Under the line, the three joins' answers
// and the online store's own answer. Rows not yet written at the drawing's time are hollow. Nothing moves at rest.
import { useStep } from "@/player/provider";
import { ex, JOIN_LABEL, JOINS, PICK, ROWS, secs, START, STEPS, VALUE, type Moment } from "./scenes";

const WIDTH = 340;
const [LEFT, RIGHT] = [24, 324];
const [EVENT, STORE] = [64, 104]; // lane centres
const SLOT = 150; // top of the first answer
const BOX = SLOT + 3 * 28 + 6;
const HEIGHT = BOX + 52;
const muted = "fill-muted-foreground font-mono text-[11px]";
const ink = "fill-ink font-mono text-[11px]";

const t0 = secs(ROWS[0].event) - 20;
const t1 = secs(ROWS[ROWS.length - 1].created) + 10;
const x = (hms: string) => LEFT + ((secs(hms) - t0) / (t1 - t0)) * (RIGHT - LEFT);
const TICKS = [0, 1, 2].map((i) => {
  const s = Math.ceil(t0 / 60) * 60 + i * 60;
  return `${String(Math.floor(s / 3600)).padStart(2, "0")}:${String(Math.floor(s / 60) % 60).padStart(2, "0")}`;
});

function Answer({ join, y, shown }: { join: (typeof JOINS)[number]; y: number; shown: boolean }) {
  const row = ROWS[PICK[join]];
  return (
    <g data-answer={join}>
      <rect x={8.5} y={y + 0.5} width={WIDTH - 17} height={22} rx={6} className="fill-plate stroke-edge" />
      <text x={18} y={y + 15} className={shown ? ink : muted}>{shown ? `${JOIN_LABEL[join]}: ${VALUE[join]} (row of ${row.event})` : `${JOIN_LABEL[join]}: waiting`}</text>
    </g>
  );
}

export function FeatureStage() {
  const step = useStep();
  const moment: Moment = step ? STEPS[step.index].moment : START;
  const written = (created: string) => secs(created) <= secs(moment.at);
  const said = [
    moment.payment ? `Payment at ${ex.ts}, fraud.` : "",
    ...moment.filled.map((j) => `${JOIN_LABEL[j]}: ${VALUE[j]}.`),
    `Online store, ${moment.store.note}: ${moment.store.value}.`,
  ].join(" ");
  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[30rem] flex-col items-center gap-2">
      <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={`${ex.card_id}: ${ROWS.length} feature rows. ${said}`}>
        <text x={8} y={16} className={muted}>{`${ex.card_id}: count of the last 10 minutes`}</text>
        <text x={8} y={EVENT - 20} className={muted}>event time</text>
        <text x={8} y={STORE + 22} className={muted}>reached the online store</text>
        <line x1={LEFT} x2={RIGHT} y1={EVENT} y2={EVENT} className="stroke-edge" />
        <line x1={LEFT} x2={RIGHT} y1={STORE} y2={STORE} className="stroke-edge" />
        {TICKS.map((tick) => (
          <text key={tick} x={x(`${tick}:00`)} y={STORE + 38} textAnchor="middle" className={muted}>{tick}</text>
        ))}
        {moment.payment && (
          <g data-payment>
            <line x1={x(ex.ts)} x2={x(ex.ts)} y1={EVENT - 16} y2={STORE + 8} className="stroke-ink" />
            <text x={x(ex.ts) + 8} y={EVENT - 20} textAnchor="start" className={ink}>{`payment ${ex.ts}, fraud`}</text>
          </g>
        )}
        {ROWS.map((row, i) => {
          const lit = moment.lit === i;
          const done = written(row.created);
          const tone = lit ? "stroke-accent" : "stroke-edge";
          return (
            <g key={row.event} data-row={row.event} data-lit={lit ? "" : undefined} data-written={done ? "" : undefined}>
              <line x1={x(row.event)} y1={EVENT} x2={x(row.created)} y2={STORE} className={tone} />
              <circle cx={x(row.event)} cy={EVENT} r={4} className={lit ? "fill-accent stroke-accent" : "fill-ink stroke-ink"} />
              <rect x={x(row.created) - 4} y={STORE - 4} width={8} height={8} rx={1.5} className={`${tone} ${done ? (lit ? "fill-accent" : "fill-muted-foreground") : "fill-plate"}`} />
              <text x={x(row.event)} y={EVENT - 8} textAnchor="middle" className={lit ? "fill-accent font-mono text-[11px] font-semibold" : ink}>{row.value}</text>
            </g>
          );
        })}
        {JOINS.map((join, i) => (
          <Answer key={join} join={join} y={SLOT + i * 28} shown={moment.filled.includes(join)} />
        ))}
        <g data-store>
          <rect x={8.5} y={BOX + 0.5} width={WIDTH - 17} height={44} rx={10} className="fill-plate stroke-edge" />
          <text x={18} y={BOX + 18} className={muted}>{`online store, ${ex.card_id}, ${moment.store.note}`}</text>
          <text data-store-value x={18} y={BOX + 36} className={ink}>{moment.store.expired ? `0: the row of ${moment.store.event} is past the TTL` : moment.store.event ? `${moment.store.value} (row of ${moment.store.event})` : `${moment.store.value}`}</text>
        </g>
      </svg>
    </div>
  );
}
