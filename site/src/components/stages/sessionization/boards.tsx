// The three ways to build visits as three small boards: what comes in, what is worked on, what is written.
import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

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

const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

const board = (title: string, description: string, panels: BoardProps["panels"]) => (
  <Board title={title} height={280} description={description} panels={panels} wires={thread} />
);

export const sessionBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "stream", label: "As events arrive", caption: "A running job keeps each open visit in memory and writes it once the rider has gone quiet.",
    content: board("As events arrive", "A running job holds the open visits and writes each one after its quiet gap.", [
      panel(left, "Events arrive", ["one at a time", "rider and time"], "Add"),
      panel(middle, "Running job", ["remembers open visits", "waits out the gap"], "Close"),
      panel(right, "Visit written", ["minutes after", "the rider goes quiet"]),
    ]),
  },
  {
    id: "incremental", label: "Incremental batch", caption: "A scheduled run rebuilds, per rider, the visits from just before the first new event to just after the last.",
    content: board("Incremental batch", "A scheduled run reads again each rider's visits from the first to the last new event, with the visits next to them, and replaces them.", [
      panel(left, "New events", ["since the last run", "late ones included"], "Find"),
      panel(middle, "Recompute window", ["first to last new event", "plus the visits beside"], "Replace"),
      panel(right, "Visits table", ["delete, then insert", "in one transaction"]),
    ]),
  },
  {
    id: "full", label: "Full recompute", caption: "A scheduled run builds every visit again from the stored events.",
    content: board("Full recompute", "A scheduled run reads every stored event and replaces the whole visits table.", [
      panel(left, "Events table", ["every stored event", "kept as they came"], "Read"),
      panel(middle, "One query", ["time before, mark,", "running total"], "Replace"),
      panel(right, "Visits table", ["rebuilt from scratch", "simple to reason about"]),
    ]),
  },
];
