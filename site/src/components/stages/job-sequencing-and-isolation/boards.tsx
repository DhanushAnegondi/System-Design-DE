// Three ways to cut the same work, each as three small panels: where it starts, what happens, what a rerun covers.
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

export const sequenceBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "one", label: "One task", caption: "One script does all five parts, so a rerun starts from the top.",
    content: board("One task", "One script runs all five parts; after a failure it runs them all again.", [
      panel(left, "One script", ["pull, load, facts,", "totals, report"], "Run"),
      panel(middle, "A late failure", ["nothing marks how", "far it got"], "Retry"),
      panel(right, "From the top", ["every part again,", "email included"]),
    ]),
  },
  {
    id: "five", label: "Five tasks", caption: "Each task stores its result, so a rerun can start at the step that failed.",
    content: board("Five tasks", "Five tasks run in order; each stores a result the next one reads.", [
      panel(left, "Finished steps", ["each result stored", "by ride day"], "Read"),
      panel(middle, "Failed step", ["reads the stored", "result before it"], "Then"),
      panel(right, "Steps after it", ["wait, then run", "once it succeeds"]),
    ]),
  },
  {
    id: "dags", label: "Two Dags", caption: "Another team keeps its own schedule and waits for your stored result.",
    content: board("Two Dags", "One Dag stores a result; a second Dag, owned by another team, waits for it.", [
      panel(left, "Your Dag", ["ends with the", "station totals"], "Stores"),
      panel(middle, "Station totals", ["the handover:", "ride day, version"], "Wakes"),
      panel(right, "Their Dag", ["a sensor or an asset", "starts their work"]),
    ]),
  },
];
