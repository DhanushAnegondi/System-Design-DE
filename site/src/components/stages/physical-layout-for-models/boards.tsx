import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { count, plan, type Query } from "./scenes";

const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width: 288, height: 214, nextLabel,
    content: (
      <HeaderBox width={288} height={214} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={86 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const months = (query: Query) => `${plan(query, "monthly").partitions.length} of 12 months`;
const buffers = (query: Query) => count(plan(query, "monthly").buffers, "buffer");

// Three independent readers, so no thread joins them.
const readers = (
  <Board
    title="Three readers, three filters" height={336}
    description="Operations filters one day, finance one month, support one rider."
    panels={[
      panel(left, "Operations", ["rides per station", "for one day", "filter: started_at"]),
      panel(middle, "Finance", ["revenue by plan", "for one month", "filter: started_at"]),
      panel(right, "Support", ["a rider's newest", "five rides", "filter: member_key"]),
    ]}
  />
);

const pruned = (
  <Board
    title="What monthly partitions skip" height={336}
    description="One day and one month read June only. Member history reads every month."
    panels={[
      panel(left, "One day", [months("W1"), buffers("W1")]),
      panel(middle, "June as a range", [months("W2"), buffers("W2")]),
      panel(right, "Member history", [months("W3"), buffers("W3")]),
    ]}
  />
);

const correction = (
  <Board
    title="A start time is corrected" height={336}
    description="Version 2 of ride r900 moves into July. The loader has the key row accept the higher version, then replaces the ride row."
    panels={[
      panel(left, "Message", ["ride r900, version 2", "start moves from", "30 June to 1 July"], "read"),
      panel(middle, "Loader", ["checks ride_key:", "only a higher", "version passes"], "write"),
      panel(right, "Two tables", ["ride_key: version 2", "fct_ride: June row out,", "July row in", "same transaction"]),
    ]}
    wires={[
      { id: "read", points: [[308, 170], [356, 170]], label: { text: "read", at: [332, 162] } },
      { id: "write", points: [[644, 170], [692, 170]], label: { text: "write", at: [668, 162] } },
    ]}
  />
);

export const boards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  { id: "readers", label: "Three readers", caption: "Write the queries down before choosing a layout.", content: readers },
  { id: "pruned", label: "What is read", caption: "A layout helps the filters that match the way it is arranged.", content: pruned },
  { id: "correction", label: "A correction", caption: "Partitioning changes what keeps a ride ID unique.", content: correction },
];
