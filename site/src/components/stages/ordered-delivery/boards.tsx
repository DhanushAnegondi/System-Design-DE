import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture, names } from "./scenes";
import { SIMULATED } from "@/components/proto/readouts/simulated";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content: ReactNode = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const wires = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const records = capture.order.records as unknown as [number, number, string, number, string][];
const partition = (x: number, n: number) => {
  const held = records.filter((r) => r[0] === n);
  return panel(x, `Partition ${n}`, held.map((r) => `offset ${r[1]}: ${r[2]}#${r[3]} ${r[4]}`));
};

const partitions = (
  <Board
    title="One bike, one partition" height={280}
    description="Our one sender keys by bike ID and writes each bike's events in sequence, so its three events sit in one partition in that order."
    panels={[partition(left, 0), partition(middle, 1), partition(right, 2)]}
    // Partitions are independent of each other: no thread between them.
    wires={[]}
  />
);

const check = (
  <Board
    title="The receiver compares numbers" height={280}
    description="The consumer applies an event only if its sequence number is higher than the stored one."
    panels={[
      panel(left, "Event arrives", ["bike ID", "sequence number", "status"], "Compare"),
      panel(middle, "Stored row", ["higher number?", "equal number?", "lower number?"], "Outcome"),
      panel(right, "Outcome", ["higher: applied", "equal, same: duplicate", "equal, other: conflict, held", "lower: stale"]),
    ]}
    wires={wires}
  />
);

const [first, second] = capture.simulation.one_per_key.requests;

const packed = (
  <Board
    title="One event per bike in a request" height={280} footnote={SIMULATED}
    description="Each request takes at most the oldest unsent event of each bike, and a failed event stays first for its bike."
    panels={[
      panel(left, "Request 1", [names(first), "b1#1 fails"], "Confirm"),
      panel(middle, "Request 2", [names(second), "b1#1 again, first for b1", "b1#2 has to wait"], "Confirm"),
      panel(right, "Then", [names(capture.simulation.one_per_key.requests[2]), `then ${names(capture.simulation.one_per_key.requests[3])}`]),
    ]}
    wires={wires}
  />
);

export const orderBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "partitions", label: "Partitions", caption: "Order is kept inside a partition, so the key decides what stays in order.", content: partitions },
  { id: "check", label: "Receiver check", caption: "An old event that arrives late changes nothing.", content: check },
  { id: "packing", label: "One per bike", caption: "A bike's next event leaves only after the earlier one is confirmed.", content: packed },
];
