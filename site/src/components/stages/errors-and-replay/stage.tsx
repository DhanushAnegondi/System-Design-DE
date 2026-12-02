"use client";

// Source topic, processing step with its dead letter topic, sink table; each order is a row under named columns.
// As on the Kafka stage, every element sits at its end position and a step forward replays it from where it was;
// at rest, on a jump and under reduced motion no motion class is set.
import { useSyncExternalStore, type CSSProperties } from "react";
import { useStepClock } from "@/components/proto/iceberg/iceberg-block/motion";
import { cornerCurve, curvePath, threadPath } from "@/components/proto/thread/geometry";
import { usePlayer, useStep } from "@/player/provider";
import { BAD, order, planted, RECORDS, scene, type ErrorFrame, type Rec, type State } from "./scenes";
import "../kafka-partitions-offsets-groups/activity.css";
import "./activity.css";
import { Simulated } from "@/components/proto/readouts/simulated";

/** One step's longest movement (the last delay plus a move). */
const MOVE = 2800;
const TRAVEL = 950;
/** Through the step, two legs. */
const PASS = 1300;
/** The wait before the retry, and when the record behind it sets off. */
const WAIT = 700;
const FOLLOW = 1400;
/** One order as a row: its width, height and the step from one row to the next. */
const ROW = { w: 296, h: 20, pitch: 24 };
/** Box heights: a title, the column names, then the rows. */
const SOURCE_H = 138;
const MID_H = 116;
const SINK_H = 162;
const REPAIR_H = 76;
const GAP = 14;
/** The room beside the boxes for the wire that passes them. */
const SIDE = 12;
const WORDS = { running: "running", stopped: "task stopped", waiting: "waiting to retry" };
/** Where each column's text starts inside a row; a column with `end` ends there. */
const COLUMNS = [
  { name: "offset", x: 6, end: false },
  { name: "order", x: 68, end: false },
  { name: "customer", x: 128, end: false },
  { name: "amount", x: 230, end: true },
  { name: "status", x: 238, end: false },
];

const plate = "fill-plate stroke-edge";
const muted = "fill-muted-foreground font-mono text-[11px]";
const wire = "fill-none stroke-lo [stroke-dasharray:2_3]";
type Spot = [number, number];
const move = ([x, y]: Spot) => `translate(${x}px, ${y}px)`;

function Name({ x, y, children, className = muted }: { x: number; y: number; children: string; className?: string }) {
  return (
    <text x={x} y={y} textAnchor="middle" className={className}>
      {children}
    </text>
  );
}

function Cell({ column, y, className, children }: { column: (typeof COLUMNS)[number]; y: number; className: string; children: string }) {
  return (
    <text x={column.x} y={y} textAnchor={column.end ? "end" : "start"} className={className}>
      {children}
    </text>
  );
}

/** One order. `fixed` shows the generator's amount; otherwise the planted record shows what is wrong with it. */
function Row({ rec, accent, offset, fixed }: { rec: Rec; accent?: boolean; offset?: boolean; fixed?: boolean }) {
  const o = order(rec);
  const bad = rec === planted.order_id && !fixed;
  const cells = [offset ? `offset ${o.offset}` : "", o.order_id, o.customer_id, bad ? planted.value : o.amount, o.status];
  return (
    <>
      <rect width={ROW.w} height={ROW.h} rx={4} className={accent ? "fill-(--accent-tint) stroke-accent" : plate} />
      {cells.map(
        (value, i) =>
          value && (
            <Cell key={COLUMNS[i].name} column={COLUMNS[i]} y={14} className={`font-mono text-[11px] ${accent ? "fill-accent" : "fill-ink"} ${bad && i === 3 ? "font-semibold" : ""}`}>
              {value}
            </Cell>
          ),
      )}
    </>
  );
}

type Area = { x: number; y: number; w: number; h: number };

/** A box with its title and the names of the columns its rows use. */
function Box({ x, y, w, h, title, offset, stopped }: Area & { title: string; offset?: boolean; stopped?: boolean }) {
  return (
    <>
      <rect x={x + 0.5} y={y + 0.5} width={w - 1} height={h - 1} rx={12} strokeDasharray={stopped ? "4 3" : undefined} className={`fill-plate ${stopped ? "stroke-accent" : "stroke-edge"}`} />
      <Name x={x + w / 2} y={y + 17} className="fill-ink font-mono text-[12px]">
        {title}
      </Name>
      <g transform={`translate(${x + (w - ROW.w) / 2} 0)`}>
        {COLUMNS.slice(offset ? 0 : 1).map((column) => (
          <Cell key={column.name} column={column} y={y + 32} className="fill-muted-foreground font-mono text-[10px]">
            {column.name}
          </Cell>
        ))}
      </g>
    </>
  );
}

/** Wide: the step on the left, dead letter topic and repair job on the right. Narrow: one under the other. */
function layout(width: number) {
  const wide = width > 500;
  const half = (width - 8) / 2;
  const source = { x: 0, y: 0, w: width, h: SOURCE_H };
  const step = { x: 0, y: SOURCE_H + GAP, w: wide ? half : width, h: wide ? MID_H : 92 };
  // Both leave room for the return wire on the right; on a phone also for the direct wire on the left.
  const side = { x: wide ? half + 8 : SIDE, w: wide ? half - SIDE : width - 2 * SIDE };
  const dlq = { ...side, y: wide ? step.y : step.y + step.h + GAP, h: MID_H };
  const repair = { ...side, y: dlq.y + dlq.h + GAP, h: REPAIR_H };
  const sink = { x: 0, y: repair.y + repair.h + GAP, w: width, h: SINK_H };
  const row = (box: Area, dy: number): Spot => [box.x + (box.w - ROW.w) / 2, box.y + dy];
  const mid = step.x + step.w / 2;
  const under = step.y + step.h;
  const back = width - SIDE / 2;
  const down = (x: number, y1: number, y2: number) => threadPath({ x, y: y1 }, { x, y: y2 }, x, "y");
  const intoDlq = wide ? threadPath({ x: step.w, y: step.y + 48 }, { x: dlq.x, y: step.y + 48 }, step.y + 48, "x") : down(width / 2, under, dlq.y);
  // On a phone the direct wire passes the two boxes on its way down, in the gutter on their left.
  const past = curvePath([[2 * SIDE, under], [-SIDE / 6, under], [-SIDE / 6, sink.y], [2 * SIDE, sink.y]]);
  const out = repair.x + repair.w;
  return {
    boxes: { source, step, dlq, repair, sink },
    height: sink.y + sink.h + 24,
    wires: [
      down(wide ? mid : width / 2, SOURCE_H, step.y),
      wide ? down(mid, under, sink.y) : past,
      intoDlq,
      down(dlq.x + dlq.w / 2, dlq.y + dlq.h, repair.y),
      curvePath(cornerCurve([out, repair.y + 20], [back, repair.y + 20], [back, SOURCE_H])),
    ].join(" "),
    source: (rec: Rec) => row(source, 38 + RECORDS.indexOf(rec) * ROW.pitch),
    step: row(step, 38),
    dlq: row(dlq, 38),
    fixed: row(repair, 28),
    sink: (i: number) => row(sink, 38 + i * ROW.pitch),
  };
}

type DrawingProps = { frame: ErrorFrame; before?: State; width: number; moving: boolean; speed: number };

function Drawing({ frame, before, width, moving, speed }: DrawingProps) {
  const { state } = frame;
  const at = layout(width);
  const { source, step, dlq, repair, sink } = at.boxes;
  const retry = frame.id === "retry";

  const timed = (wait: number, ms: number) => ({ animationDelay: `${wait / speed}ms`, animationDuration: `${ms / speed}ms` });
  /** An element at `to` that comes from `from`, by way of `via` when it passes through the step. */
  const motion = (to: Spot, from?: Spot, via?: Spot, wait = 0) => {
    const go = moving && from !== undefined;
    const vars = go ? { "--from": move(from), "--via": via && move(via), ...timed(wait, via ? PASS : TRAVEL) } : {};
    return { className: go ? (via ? "e-pass" : "k-move") : undefined, style: { transform: move(to), ...vars } as CSSProperties };
  };
  /** Shows after `wait`: for what is caused by something that moves first. */
  const late = (changed: boolean, wait: number) => (moving && changed ? { className: "k-late", style: { animationDelay: `${wait / speed}ms` } } : {});

  const chip = (place: string, rec: Rec, to: Spot, from: Spot | undefined, options: { via?: Spot; wait?: number; accent?: boolean; tag?: string; key?: string } = {}) => (
    <g key={options.key ?? `${place}-${rec}`} data-record={rec} data-place={place} data-tag={options.tag} {...motion(to, from, options.via, options.wait)}>
      <Row rec={rec} accent={options.accent} offset={place === "source" || place === "step"} fixed={place === "fixed" || place === "sink"} />
    </g>
  );
  /** A few words at a fixed place, shown once what they describe has arrived. */
  const note = (x: number, y: number, words: string, accent: boolean, wait: number, changed: boolean) => (
    <g {...late(changed, wait)}>
      <Name x={x} y={y} className={`font-mono text-[10px] ${accent ? "fill-accent" : "fill-muted-foreground"}`}>
        {words}
      </Name>
    </g>
  );

  const sinkRows = state.sink.map((rec, i) => {
    const arrives = !!before && before.sink[i] !== rec;
    const fromStep = before?.step === rec;
    const replay = before?.fixed === rec;
    const from = !arrives ? undefined : fromStep ? at.step : replay ? at.fixed : at.source(rec);
    const duplicate = state.sink.indexOf(rec) < i;
    const tag = duplicate ? "duplicate" : frame.id === "keyed" && rec === BAD ? "same row" : undefined;
    const [x, y] = at.sink(i);
    return (
      <g key={i}>
        {chip("sink", rec, at.sink(i), from, {
          via: arrives && !fromStep ? at.step : undefined,
          wait: retry ? (fromStep ? WAIT : FOLLOW) : 0,
          accent: duplicate,
          tag,
        })}
        {/* In the offset column, which a table row leaves empty. */}
        {tag && note(x + 32, y + 14, tag, true, PASS, true)}
      </g>
    );
  });

  const status = WORDS[state.task];
  const changed = !!before && before.task !== state.task;
  const stepMid = step.x + step.w / 2;
  const dlqMid = dlq.x + dlq.w / 2;

  return (
    <>
      <path d={at.wires} className="fill-none stroke-edge [stroke-width:1.25px] [stroke-linecap:round]" />

      <g data-box="source">
        <Box {...source} title="orders topic" offset />
        {!state.source.length && (
          <g {...late(!!before?.source.length, FOLLOW)}>
            <Name x={width / 2} y={80}>
              all four read
            </Name>
          </g>
        )}
      </g>

      <g data-box="step" data-task={state.task}>
        <Box {...step} title="convert, transform" offset stopped={state.task === "stopped"} />
        <g key={status} {...late(changed, retry ? WAIT : TRAVEL)}>
          <Name x={stepMid} y={step.y + 76} className={state.task === "running" ? muted : "fill-accent font-mono text-[11px] font-medium"}>
            {status}
          </Name>
        </g>
        {moving && retry && <rect x={stepMid - 40} y={step.y + 82} width={80} height={3} rx={1.5} className="e-wait fill-accent" style={timed(0, WAIT)} />}
      </g>

      <g data-box="dlq">
        <Box {...dlq} title="dead letter topic" />
        {!state.dlq && (
          <Name x={dlqMid} y={dlq.y + 66}>
            empty
          </Name>
        )}
        {state.dlq && (
          <>
            {note(dlqMid, at.dlq[1] + 34, `source offset ${order(state.dlq).offset}: topic orders, partition 0`, false, TRAVEL, !!before && !before.dlq)}
            {note(dlqMid, at.dlq[1] + 50, `error: amount "${planted.value}" is not a number`, true, TRAVEL, !!before && !before.dlq)}
            {note(dlqMid, at.dlq[1] + 66, "original record, context in headers", false, TRAVEL, !!before && !before.dlq)}
          </>
        )}
      </g>

      <g data-box="repair">
        <rect x={repair.x + 0.5} y={repair.y + 0.5} width={repair.w - 1} height={repair.h - 1} rx={12} className={plate} />
        <Name x={dlqMid} y={repair.y + 17} className="fill-ink font-mono text-[12px]">
          repair / replay job
        </Name>
        {state.fixed ? note(dlqMid, repair.y + 66, "fixed copy, sent back to the input", false, TRAVEL, !!before && !before.fixed) : <Name x={dlqMid} y={repair.y + 44}>yours to write</Name>}
      </g>

      <g data-box="sink">
        <Box {...sink} title={frame.id === "keyed" ? "orders table: reset, upsert by order_id" : "orders table"} />
        {RECORDS.map((rec, i) => (
          <rect key={rec} x={at.sink(i)[0]} y={at.sink(i)[1]} width={ROW.w} height={ROW.h} rx={4} className={wire} />
        ))}
      </g>

      {state.source.map((rec) => chip("source", rec, at.source(rec), undefined, { accent: rec === BAD }))}
      {state.step && chip("step", state.step, at.step, before && before.step !== state.step ? at.source(state.step) : undefined, { accent: true })}
      {state.dlq && chip("dlq", state.dlq, at.dlq, before && !before.dlq ? at.step : undefined, { accent: true })}
      {state.fixed && chip("fixed", state.fixed, at.fixed, before && !before.fixed ? at.dlq : undefined)}
      {sinkRows}
      {/* The second keyed delivery ends on the row already there, so it is drawn only while it travels. */}
      {moving && frame.id === "keyed" && frame.again && (
        <g data-record={frame.again} {...motion(at.sink(state.sink.indexOf(frame.again)), at.fixed, at.step)}>
          <Row rec={frame.again} fixed />
        </g>
      )}
    </>
  );
}

/** The drawing in words, for a reader who cannot see it. */
function describe({ title, state }: ErrorFrame) {
  const list = (recs: Rec[]) => recs.join(", ") || "nothing";
  const parts = [
    `waiting in the topic: ${list(state.source)}`,
    `step ${WORDS[state.task]}${state.step ? ` on ${state.step}` : ""}`,
    `dead letter topic: ${state.dlq ? `${state.dlq} with amount ${planted.value}, source offset ${order(state.dlq).offset}, not a number` : "empty"}`,
    `repair job: ${state.fixed ? `a fixed copy with amount ${order(state.fixed).amount}` : "nothing"}`,
    `table rows: ${list(state.sink)}`,
  ];
  return `${scene.name}: ${title}. ${parts.join(". ")}.`;
}

const narrowQuery = () => window.matchMedia?.("(max-width: 639px)");
const watchWidth = (changed: () => void) => {
  const query = narrowQuery();
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
};

export function ErrorsStage() {
  const step = useStep();
  const { speed } = usePlayer();
  const index = step ? step.index + 1 : 0;
  // Only a step forward moves; the clock is Infinity at rest and under reduced motion.
  const moving = useStepClock(index, MOVE / speed) < Infinity;
  const width = useSyncExternalStore(watchWidth, () => narrowQuery()?.matches ?? false, () => false) ? 340 : 624;
  const frame = scene.frames[index];
  const { height } = layout(width);

  return (
    <div className="mx-auto flex w-full min-w-0 max-w-[39rem] flex-col gap-2">
      <Simulated />
      <svg viewBox={`0 0 ${width} ${height}`} className="mx-auto block w-full" style={{ maxWidth: width }} role="img" data-moving={moving ? "" : undefined} aria-label={describe(frame)}>
        {/* Keyed by step so each step's motion starts afresh. */}
        <g key={index}>
          <Drawing frame={frame} before={index ? (frame.from ?? scene.frames[index - 1].state) : undefined} width={width} moving={moving} speed={speed} />
        </g>
        <Name x={width / 2} y={height - 6} className="fill-ink font-mono text-[11px]">
          {frame.group ?? ""}
        </Name>
      </svg>
      <p className="text-center text-mono-sm text-muted-foreground">{scene.note}</p>
    </div>
  );
}
