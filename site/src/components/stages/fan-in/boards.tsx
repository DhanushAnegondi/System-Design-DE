// The three ways to join as three small boards: what comes in, what the join does, what the report shows.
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

export const fanInBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "all", label: "Wait for all", caption: "The join holds until every zone is in, so the number is complete and may be late.",
    content: board("Wait for all", "Four zones arrive one by one and the join waits for the last one.", [
      panel(left, "Four zones", ["three in by 07:00", "west at 07:40"], "Wait"),
      panel(middle, "Join", ["runs only when", "all four are in"], "Publish"),
      panel(right, "City report", ["100 rides, complete", "out at 07:40"]),
    ]),
  },
  {
    id: "partial", label: "Partial at deadline", caption: "The join publishes what it has at 07:00, says what is missing, and replaces it later.",
    content: board("Partial at deadline", "The join publishes three zones at 07:00 and replaces them when the fourth arrives.", [
      panel(left, "Four zones", ["three in by 07:00", "west at 07:40"], "Count"),
      panel(middle, "Join", ["publishes at 07:00", "and again at 07:40"], "Replace"),
      panel(right, "City report", ["90 rides, labelled", "then 100, complete"]),
    ]),
  },
  {
    id: "first", label: "First one", caption: "The join takes whichever input succeeds first, which is only right for copies of one source.",
    content: board("First one", "The join uses the first input that succeeds and does not wait for the rest.", [
      panel(left, "Two inputs", ["two copies of one", "feed of rides"], "First"),
      panel(middle, "Join", ["takes the first", "that succeeds"], "Publish"),
      panel(right, "City report", ["one copy is used", "the other is not"]),
    ]),
  },
];
