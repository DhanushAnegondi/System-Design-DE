"use client";

// Lab route for the thread connector (K1, K2): three partitions of the captured Kafka run, two consumers.
// Send plays the nine captured orders to their partitions; the ownership button re-plugs two threads.
import { useState } from "react";
import capture from "@/generated/kafka/kafka-partitions-offsets-groups.json";
import { PillButton } from "@/components/proto/controls/pill-button";
import { type Axis, type Point, portAt, TIMING } from "@/components/proto/thread/geometry";
import { FlowItem, Thread, ThreadStage } from "@/components/proto/thread/thread";
import entry from "@/lab/entries/thread";
import { LabFrame } from "@/lab/lab-frame";

type Member = "a" | "b";
const { before, after } = capture.runs.process_then_commit.assignments as Record<"before" | "after", Partial<Record<Member, number[]>>>;
const PARTITIONS = [0, 1, 2];
const MEMBERS: Member[] = ["a", "b"];

type Box = Point & { w: number; h: number };
type Layout = {
  axis: Axis;
  size: [number, number];
  producer: Box;
  partition: (p: number) => Box;
  member: Record<Member, Box>;
};

// Left to right on a wide screen, top to bottom on a phone.
const WIDE: Layout = {
  axis: "x",
  size: [1000, 380],
  producer: { x: 16, y: 150, w: 160, h: 80 },
  partition: (p) => ({ x: 360, y: 36 + p * 118, w: 200, h: 72 }),
  member: { a: { x: 770, y: 64, w: 204, h: 88 }, b: { x: 770, y: 250, w: 204, h: 88 } },
};
const TALL: Layout = {
  axis: "y",
  size: [360, 520],
  producer: { x: 100, y: 8, w: 160, h: 56 },
  partition: (p) => ({ x: 8 + p * 118, y: 180, w: 108, h: 72 }),
  member: { a: { x: 12, y: 420, w: 160, h: 80 }, b: { x: 188, y: 420, w: 160, h: 80 } },
};

const middle = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2 });
const entryPort = (b: Box, axis: Axis, i = 0, n = 1): Point =>
  axis === "x" ? { x: b.x, y: portAt(middle(b).y, i, n) } : { x: portAt(middle(b).x, i, n), y: b.y };
const exitPort = (b: Box, axis: Axis): Point => (axis === "x" ? { x: b.x + b.w, y: middle(b).y } : { x: middle(b).x, y: b.y + b.h });

function Node({ box, name, note }: { box: Box; name: string; note: string }) {
  const { x, y } = middle(box);
  return (
    <g textAnchor="middle">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={16} className="fill-plate stroke-edge" />
      <text x={x} y={y - 3} className="fill-ink font-sans [font-size:15px] font-semibold">
        {name}
      </text>
      <text x={x} y={y + 15} className="fill-muted-foreground font-mono [font-size:11px]">
        {note}
      </text>
    </g>
  );
}

type View = { moved: boolean; trip: number; paused: boolean; snap: boolean };

function Picture({ layout, view, className }: { layout: Layout; view: View; className: string }) {
  const { axis, size, producer, member } = layout;
  const owners = view.moved ? after : before;
  return (
    <ThreadStage
      label={`Three partitions and their owners: ${MEMBERS.map((m) => `consumer ${m.toUpperCase()} has ${owners[m]?.join(", ") ?? "none"}`).join("; ")}.`}
      axis={axis}
      paused={view.paused}
      viewBox={`0 0 ${size[0]} ${size[1]}`}
      className={className}
    >
      <Node box={producer} name="Orders service" note="producer" />
      {PARTITIONS.map((p) => (
        <Thread key={p} feed from={exitPort(producer, axis)} to={entryPort(layout.partition(p), axis)}>
          {view.trip > 0 &&
            capture.orders.map(
              (order, i) =>
                order.partition === p && <FlowItem key={`${view.trip}-${order.order_id}`} label={order.order_id} delay={i * TIMING.pitch} />,
            )}
        </Thread>
      ))}
      {PARTITIONS.map((p) => (
        <Node key={p} box={layout.partition(p)} name={`partition ${p}`} note="topic orders" />
      ))}
      {MEMBERS.map((m) => (
        <Node key={m} box={member[m]} name={`Consumer ${m.toUpperCase()}`} note={owners[m] ? `owns ${owners[m]!.join(", ")}` : "stopped"} />
      ))}
      {PARTITIONS.map((p) => {
        const owner = MEMBERS.find((m) => owners[m]?.includes(p))!;
        const mine = owners[owner]!;
        return (
          <Thread key={p} from={exitPort(layout.partition(p), axis)} to={entryPort(member[owner], axis, mine.indexOf(p), mine.length)} snap={view.snap} />
        );
      })}
    </ThreadStage>
  );
}

export default function ThreadLabPage() {
  const [view, setView] = useState<View>({ moved: false, trip: 0, paused: false, snap: false });
  const set = (next: Partial<View>) => setView((now) => ({ ...now, snap: false, ...next }));
  return (
    <LabFrame entry={entry} hint="Send the captured orders, stop consumer A to move its partitions, and pause in mid-move.">
      <div role="group" aria-label="Thread controls" className="mt-6 flex flex-wrap gap-2">
        <PillButton onClick={() => set({ trip: view.trip + 1, paused: false })}>send orders</PillButton>
        <PillButton onClick={() => set({ moved: !view.moved, paused: false })}>{view.moved ? "restore A" : "stop A"}</PillButton>
        <PillButton onClick={() => set({ paused: !view.paused })}>{view.paused ? "resume" : "pause"}</PillButton>
        <PillButton onClick={() => set({ moved: false, trip: 0, paused: false, snap: true })}>reset</PillButton>
      </div>
      <div data-parity-state="rest" className="mt-6 max-w-5xl">
        <Picture layout={WIDE} view={view} className="hidden w-full sm:block" />
        <Picture layout={TALL} view={view} className="mx-auto block w-full max-w-sm sm:hidden" />
      </div>
    </LabFrame>
  );
}
