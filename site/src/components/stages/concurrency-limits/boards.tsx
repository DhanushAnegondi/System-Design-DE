// Four things two runs can share, each as three small panels: what is shared, what that allows, what protects it.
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

export const runnerBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "days", label: "Separate days", caption: "Runs that touch different days can go side by side.",
    content: board("Separate days", "Two runs write different ride days, so many can run at once.", [
      panel(left, "Shared", ["nothing: each run", "owns one day"], "So"),
      panel(middle, "How many", ["many at once"], "Protect"),
      panel(right, "Guard", ["each day checks", "its versions"]),
    ]),
  },
  {
    id: "order", label: "Needs yesterday", caption: "A run that starts from the previous result has to wait for it.",
    content: board("Needs yesterday", "Each day starts from the day before, so one run at a time, in order.", [
      panel(left, "Shared", ["the previous day's", "result"], "So"),
      panel(middle, "How many", ["one, in order"], "Protect"),
      panel(right, "Guard", ["only the next day", "may be applied"]),
    ]),
  },
  {
    id: "limit", label: "Shared limit", caption: "Runs that only share a resource can go up to what it holds.",
    content: board("Shared limit", "Runs share database connections, so run as many as the connections hold.", [
      panel(left, "Shared", ["database", "connections"], "So"),
      panel(middle, "How many", ["many, up to what", "the limit holds"], "Protect"),
      panel(right, "Cap", ["a pool counts", "slots per task"]),
    ]),
  },
  {
    id: "table", label: "Shared table", caption: "Writers of one table can collide when they commit.",
    content: board("Shared table", "Many writers commit to one lakehouse table, which needs conflict handling.", [
      panel(left, "Shared", ["one table's", "commit"], "So"),
      panel(middle, "How many", ["many, with", "conflict handling"], "Protect"),
      panel(right, "Handling", ["separate files,", "or take turns"]),
    ]),
  },
];
