// The two ideas, each as three small panels. The first three are alternatives, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

// Desk arrows between the three steps; a phone draws its own from each panel's `nextLabel`.
const thread = [
  { id: "first", points: [[308, 148], [356, 148]] },
  { id: "second", points: [[644, 148], [692, 148]] },
] as const;

export const ideaBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "ways", label: "Three ways", caption: "Work the answer out on every read, store a copy, or keep your own table up to date.",
    content: (
      <Board title="Three ways" height={280} description="Three alternative ways to answer rides per day: a plain view that runs the query on every read, a materialized view that stores the result until a refresh, and a summary table that your own job keeps up to date." panels={[
        panel(left, "Plain view", ["runs the query", "on every read"]),
        panel(middle, "Materialized view", ["a stored copy,", "until a refresh"]),
        panel(right, "Summary table", ["your job redoes", "what changed"]),
      ]} />
    ),
  },
  {
    id: "marks", label: "Mark and redo", caption: "A change writes a note of which day it touched, and a job redoes only those days.",
    content: (
      <Board title="Mark and redo" height={280} wires={thread} description="A write to rides adds a change mark for the day in the same transaction, and a job later claims the marks and redoes those days in the summary." panels={[
        panel(left, "Write a ride", ["and its mark,", "together"], "Mark"),
        panel(middle, "Change marks", ["which days", "need another look"], "Claim"),
        panel(right, "Redo the day", ["from the rides,", "then note the time"]),
      ]} />
    ),
  },
];
