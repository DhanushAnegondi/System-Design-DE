"use client";

// Producer, three partition logs and a two-member group, drawn from the captured runs. Threads join them: a
// record travels its thread once, and a thread bends to its new owner after a rebalance. A step forward plays;
// a jump, a step back or reduced motion shows the end state. Wide screens run left to right, narrow ones down.
import { useEffect, useEffectEvent, useState, useSyncExternalStore } from "react";
import { type Axis, type Point, portAt } from "@/components/proto/thread/geometry";
import { FlowItem, Thread, ThreadStage, useStageClock } from "@/components/proto/thread/thread";
import { reducedMotion } from "@/lib/motion";
import { usePlayer, useStep } from "@/player/provider";
import { type Frame, frames, MARKER, type Member, MEMBERS, orders, PARTS, type State, stepEvents, trace } from "./scenes";

type Box = { x: number; y: number; w: number; h: number };
type Layout = {
  axis: Axis;
  view: string;
  width: number;
  producer: Box;
  chip: (i: number) => Point;
  topic: Point;
  group: Point;
  partition: (p: number) => Box;
  cell: (p: number, offset: number) => Box;
  member: Record<Member, Box>;
};

const row = (p: number) => 164 + p * 118;
const WIDE: Layout = {
  axis: "x",
  view: "0 84 1000 376",
  width: 1000,
  producer: { x: 16, y: 152, w: 160, h: 236 },
  chip: (i) => ({ x: 58 + (i % 2) * 76, y: 226 + Math.floor(i / 2) * 22 }),
  topic: { x: 444, y: 104 },
  group: { x: 872, y: 112 },
  partition: (p) => ({ x: 288, y: row(p) - 48, w: 312, h: 100 }),
  cell: (p, offset) => ({ x: 300 + offset * 74, y: row(p) - 22, w: 70, h: 44 }),
  member: { a: { x: 770, y: 136, w: 204, h: 108 }, b: { x: 770, y: 326, w: 204, h: 108 } },
};
const column = (p: number) => 6 + p * 118;
const TALL: Layout = {
  axis: "y",
  view: "0 0 360 608",
  width: 360,
  producer: { x: 8, y: 4, w: 344, h: 100 },
  chip: (i) => ({ x: 72 + (i % 3) * 108, y: 60 + Math.floor(i / 3) * 16 }),
  topic: { x: 52, y: 132 },
  group: { x: 180, y: 602 },
  partition: (p) => ({ x: column(p), y: 168, w: 112, h: 232 }),
  cell: (p, offset) => ({ x: column(p) + 10, y: 208 + offset * 40, w: 96, h: 36 }),
  member: { a: { x: 6, y: 476, w: 168, h: 108 }, b: { x: 186, y: 476, w: 168, h: 108 } },
};

const middle = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const entry = (b: Box, axis: Axis, i = 0, n = 1): Point =>
  axis === "x" ? { x: b.x, y: portAt(middle(b).y, i, n) } : { x: portAt(middle(b).x, i, n), y: b.y };
const exit = (b: Box, axis: Axis): Point => (axis === "x" ? { x: b.x + b.w, y: middle(b).y } : { x: middle(b).x, y: b.y + b.h });
const upper = (member: string) => member.toUpperCase();
const order = (id: string) => orders.find((o) => o.order_id === id)!;
const TAG = { done: "processed", again: "processed again", read: "read, not processed", lost: "never processed" };

const label = "fill-ink font-mono text-[11px]";
const muted = "fill-muted-foreground font-mono text-[11px]";
const name = "fill-ink font-sans text-[15px] font-semibold";
const plate = "fill-plate stroke-edge";
const centred = { textAnchor: "middle" } as const;

type DrawingProps = { layout: Layout; state: State; frame: Frame; live: boolean; snap: boolean; speed: number };

function Drawing({ layout, state, frame, live, snap, speed }: DrawingProps) {
  const { axis, producer, partition, cell, member } = layout;
  const wide = axis === "x";
  const sent = new Set(orders.slice(0, state.logged).map((o) => o.order_id));
  const items = (p: number, feed: boolean) =>
    live &&
    frame.items
      .filter((item) => item.partition === p && item.feed === feed)
      .map((item) => <FlowItem key={`${frame.id}-${item.order}`} label={item.order} delay={item.at} />);
  const head = middle(producer).x;

  return (
    // No key on the drawing: the threads must stay mounted so they can bend. Items are keyed by step.
    <g>
      <rect x={producer.x} y={producer.y} width={producer.w} height={producer.h} rx={20} className={plate} />
      <text x={head} y={producer.y + 26} {...centred} className={name}>
        Orders service
      </text>
      <text x={head} y={producer.y + 42} {...centred} className={muted}>
        key = customer id
      </text>
      {orders.map((o, i) => (
        <text key={o.order_id} {...layout.chip(i)} {...centred} className={label} opacity={sent.has(o.order_id) ? 0.25 : 1}>
          {o.order_id}
        </text>
      ))}
      <text x={layout.topic.x} y={layout.topic.y} {...centred} className={name}>
        topic orders
      </text>
      <text {...layout.group} {...centred} data-group={state.group} className={label}>
        {`group ${state.group}`}
      </text>

      {PARTS.map((p) => (
        <Thread key={p} feed from={exit(producer, axis)} to={entry(partition(p), axis)}>
          {items(p, true)}
        </Thread>
      ))}

      {PARTS.map((p) => {
        const box = partition(p);
        const { x } = middle(box);
        const position = state.position[p];
        const committed = state.committed[p];
        const at = committed === null ? null : cell(p, committed);
        const foot = box.y + box.h - (wide ? 5 : 24);
        return (
          <g key={p} data-box={`p${p}`}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={16} className={plate} />
            <text x={wide ? box.x + 12 : x} y={box.y + 17} textAnchor={wide ? "start" : "middle"} className={label}>
              {`partition ${p}`}
            </text>
            {position !== null && (
              <text x={wide ? box.x + box.w - 12 : x} y={box.y + (wide ? 17 : 31)} textAnchor={wide ? "end" : "middle"} data-position={position} data-partition={p} className={muted}>
                {`next read ${position}`}
              </text>
            )}
            {orders
              .filter((o) => o.partition === p && sent.has(o.order_id))
              .map((o) => {
                const c = cell(p, o.offset);
                const kind = state.lost.includes(o.order_id)
                  ? "lost"
                  : committed !== null && o.offset < committed
                    ? "done"
                    : state.read.includes(o.order_id)
                      ? "read"
                      : "";
                const look = {
                  "": "fill-plate stroke-lo",
                  read: "fill-plate stroke-accent",
                  done: "fill-(--accent-ramp-1) stroke-accent",
                  lost: "fill-plate stroke-accent [stroke-width:2px]",
                }[kind];
                const lines = wide ? [`offset ${o.offset}`, o.order_id, o.amount] : [`offset ${o.offset}`, o.order_id];
                return (
                  <g key={o.order_id} data-record={o.order_id} data-state={kind}>
                    <rect x={c.x} y={c.y} width={c.w} height={c.h} rx={6} strokeDasharray={kind === "lost" ? "4 3" : undefined} className={`transition-colors ${look}`} />
                    {lines.map((line, i) => (
                      <text key={i} x={middle(c).x} y={middle(c).y + 4 + (i - (lines.length - 1) / 2) * 13} {...centred} className={i === 1 ? label : muted}>
                        {line}
                      </text>
                    ))}
                  </g>
                );
              })}
            {at && (
              <>
                {/* The marker sits where the next offset starts: under that cell, or beside it on a phone. */}
                <g
                  data-marker="committed"
                  data-partition={p}
                  data-offset={committed}
                  style={{
                    transform: wide ? `translate(${at.x - 2}px, ${at.y + at.h + 3}px)` : `translate(${at.x - 7}px, ${at.y - 2}px)`,
                    transition: live ? `transform ${MARKER / speed}ms var(--ease-hl)` : "none",
                  }}
                >
                  <path d={wide ? "M0 0l5 8h-10z" : "M6 0l-8 5v-10z"} className="fill-accent" />
                </g>
                <g data-lag={state.lag[p]} data-partition={p}>
                  {wide ? (
                    <text x={box.x + 12} y={foot} className="fill-accent font-mono text-[11px]">
                      {`committed ${committed}, lag ${state.lag[p]}`}
                    </text>
                  ) : (
                    [`committed ${committed}`, `lag ${state.lag[p]}`].map((line, i) => (
                      <text key={i} x={x} y={foot + i * 14} {...centred} className="fill-accent font-mono text-[11px]">
                        {line}
                      </text>
                    ))
                  )}
                </g>
              </>
            )}
          </g>
        );
      })}

      {MEMBERS.map((m) => {
        const box = member[m];
        const { x } = middle(box);
        const dead = state.dead === m;
        const mine = PARTS.filter((p) => state.owner[p] === m);
        const got = state.got[m];
        return (
          <g key={m} data-consumer={m} data-dead={dead ? "" : undefined}>
            <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={20} strokeDasharray={dead ? "4 3" : undefined} className={plate} />
            <text x={x} y={box.y + 24} {...centred} className={dead ? "fill-muted-foreground font-sans text-[15px] font-semibold" : name}>
              {`Consumer ${upper(m)}`}
            </text>
            <text x={x} y={box.y + 43} {...centred} className={muted}>
              {dead ? "stopped" : mine.length ? `owns partition ${mine.join(", ")}` : "no partition"}
            </text>
            {got ? (
              <g data-got={got.order} data-tag={got.tag}>
                <text x={x} y={box.y + 68} {...centred} className={dead ? muted : label}>
                  {`${got.order}, $${order(got.order).amount}`}
                </text>
                <text x={x} y={box.y + 85} {...centred} className={got.tag === "again" || got.tag === "lost" ? "fill-accent font-mono text-[11px]" : muted}>
                  {dead && got.tag === "done" ? "processed, not committed" : TAG[got.tag]}
                </text>
              </g>
            ) : (
              <text x={x} y={box.y + 68} {...centred} className={muted}>
                no record yet
              </text>
            )}
          </g>
        );
      })}

      {PARTS.map((p) => {
        const owner = state.owner[p];
        if (!owner) return null;
        const mine = PARTS.filter((q) => state.owner[q] === owner);
        return (
          <g key={`owner-${p}`} data-owner={p} data-to={owner}>
            <Thread from={exit(partition(p), axis)} to={entry(member[owner], axis, mine.indexOf(p), mine.length)} snap={snap}>
              {items(p, false)}
            </Thread>
          </g>
        );
      })}
    </g>
  );
}

/** Runs the step's cues on the stage clock, so pause and speed apply to them too. */
function Cues({ frame, onCue }: { frame: Frame; onCue: (applied: number, done: boolean) => void }) {
  const clock = useStageClock();
  const report = useEffectEvent(onCue);
  useEffect(() => {
    let applied = 0;
    return clock.add((t) => {
      while (applied < frame.cues.length && frame.cues[applied].at <= t) applied++;
      const done = t >= frame.ms;
      report(applied, done);
      return !done;
    });
  }, [clock, frame]);
  return null;
}

/** The drawing in words, for a reader who cannot see it. */
function describe(title: string, state: State) {
  const parts = PARTS.map((p) => {
    const owner = state.owner[p] ? `owned by consumer ${upper(state.owner[p]!)}` : "unassigned";
    const offsets = state.position[p] === null ? "" : `, next read ${state.position[p]}, committed ${state.committed[p] ?? "none"}`;
    return `partition ${p} ${owner}${offsets}`;
  });
  const got = MEMBERS.map((m) => {
    const last = state.got[m];
    return `consumer ${upper(m)}${state.dead === m ? " stopped" : ""}: ${last ? `${last.order} ${TAG[last.tag]}` : "nothing"}`;
  });
  return `Kafka partition logs: ${title}. ${[...parts, ...got].join(". ")}.`;
}

const narrowQuery = () => window.matchMedia?.("(max-width: 899px)");
const watchWidth = (changed: () => void) => {
  const query = narrowQuery();
  query?.addEventListener("change", changed);
  return () => query?.removeEventListener("change", changed);
};

export function KafkaStage() {
  const step = useStep();
  const { speed, status } = usePlayer();
  const index = step ? step.index + 1 : 0;
  const frame = frames[index];

  // Only a step forward moves.
  const [moved, setMoved] = useState({ index, forward: false });
  if (moved.index !== index) setMoved({ index, forward: index === moved.index + 1 && !reducedMotion() });
  // Pause pressed during play freezes the step. The player also reads "paused" once a single step is over.
  const [was, setWas] = useState({ status, index, held: false });
  if (was.status !== status || was.index !== index) {
    setWas({ status, index, held: status === "paused" && was.index === index && (was.status === "playing" || was.held) });
  }
  const [at, setAt] = useState<{ of: object; applied: number; done: boolean }>();

  const runs = moved.forward && frame.ms > 0;
  const now = at?.of === moved ? at : undefined;
  const live = runs && !now?.done;
  const state = !live ? frame.state : now?.applied ? frame.cues[now.applied - 1].state : frame.start;

  const narrow = useSyncExternalStore(watchWidth, () => narrowQuery()?.matches ?? false, () => false);
  const layout = narrow ? TALL : WIDE;
  const events = stepEvents[frame.id] ?? [];
  const title = trace.steps[index - 1]?.title ?? "Nine orders wait";

  return (
    <div className="mx-auto flex w-full min-w-0 flex-col gap-2">
      <ThreadStage
        label={describe(title, state)}
        axis={layout.axis}
        paused={was.held}
        rate={speed}
        viewBox={layout.view}
        className="mx-auto block w-full"
        style={{ maxWidth: layout.width }}
        data-moving={live ? "" : undefined}
      >
        <Drawing layout={layout} state={state} frame={frame} live={live} snap={!moved.forward || !!frame.reset} speed={speed} />
        {runs && (
          <Cues
            key={index}
            frame={frame}
            onCue={(applied, done) => setAt((old) => (old?.of === moved && old.applied === applied && old.done === done ? old : { of: moved, applied, done }))}
          />
        )}
      </ThreadStage>
      <p className="mx-auto max-w-2xl text-center text-mono-sm text-muted-foreground">
        Marker: the committed offset, where a new owner resumes. Tinted cell: committed. Outlined: read, not committed. Dashed: committed, never processed.
      </p>
      {events.length > 0 && (
        <details className="text-mono-sm text-muted-foreground">
          <summary className="min-h-6 cursor-pointer text-center">Events in this step</summary>
          <ol className="mx-auto w-fit list-none font-mono">
            {events.map((e, i) => (
              <li key={i}>{`${upper(e.member)} ${e.op} p${e.partition} offset ${e.offset}${"order_id" in e && e.order_id ? ` ${e.order_id}` : ""}`}</li>
            ))}
          </ol>
        </details>
      )}
    </div>
  );
}
