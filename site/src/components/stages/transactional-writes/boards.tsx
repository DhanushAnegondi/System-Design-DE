import type { ReactNode } from "react";
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { capture } from "./scenes";

const width = 288;
const [left, middle, right] = [20, 356, 692];
const { s1, s5, kafka } = capture;
const given = (records: (number | string)[][]) => records.map(([, value]) => value).join(", ");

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

const half = (
  <Board
    title="Each row saved on its own" height={280}
    description="The job saves one charge at a time. The third is refused, and the two saved before it stay readable."
    panels={[
      panel(left, "Night job", ["save c1, then c2", "c3 is refused"], "Each row saved"),
      panel(middle, "Charges table", ["c1 200", "c2 350"], "Read"),
      panel(right, "Report", [`${s1.charges} charges stay`, "half a bill"]),
    ]}
    wires={thread}
  />
);

const one = (
  <Board
    title="One transaction" height={280}
    description="The job writes charges, total and run record in one transaction. A report reads none of them before the commit and all of them after it."
    panels={[
      panel(left, "Night job", [`${s5.charges} charges`, "total, run record"], "One commit"),
      panel(middle, "Database", ["all 5 rows, or none", "none before commit"], "Read"),
      panel(right, "Report", ["no bill, or", "the whole bill"]),
    ]}
    wires={thread}
  />
);

const log = (
  <Board
    title="Aborted records stay in the log" height={280}
    description="One producer commits a1 and a2, aborts b1 and b2, and a plain producer writes p1. A read_committed consumer is not given the aborted records."
    panels={[
      panel(left, "Producers", ["a1, a2: commit", "b1, b2: abort", "p1: no transaction"], "Appends"),
      panel(middle, "One partition", ["offsets 0 to 6", "markers at 2 and 5"], "Poll"),
      panel(right, "read_committed", [`given ${given(kafka.k1.read_committed)}`, "not b1, b2: aborted"]),
    ]}
    wires={thread}
  />
);

export const billBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "half", label: "Half a bill", caption: "Nothing in the two rows says a third is missing.", content: half },
  { id: "one", label: "One commit", caption: "Readers move from no bill to the whole bill.", content: one },
  { id: "log", label: "In Kafka", caption: "Which records arrive depends on the consumer's setting.", content: log },
];
