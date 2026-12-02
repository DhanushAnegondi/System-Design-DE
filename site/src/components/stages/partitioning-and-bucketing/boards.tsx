// The two ideas, each as three small panels. The first three are alternatives, so no arrow joins them (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;
const [left, middle, right] = [20, 356, 692];

function panel(x: number, label: string, lines: readonly string[], { y = 64, height = 168, nextLabel }: { y?: number; height?: number; nextLabel?: string } = {}): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y, width, height, nextLabel, content };
}

// Both outcomes leave the filter, so nothing is drawn out of the discarded days.
const branch = [
  { id: "read", points: [[368, 184], [632, 120]] },
  { id: "discard", points: [[368, 184], [632, 248]] },
] as const;

export const splitBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "splits", label: "Three splits", caption: "Rows by a value, rows by a hash, or columns: pick by what the reads filter and select.",
    content: (
      <Board title="Three splits" height={280} description="Three alternative splits of one table: rows by a value such as the day, rows by a hash into a fixed number of buckets, or columns into a second table with the same key." panels={[
        panel(left, "By value", ["a day's rides in", "their own part"]),
        panel(middle, "By hash", ["a fixed number", "of buckets"]),
        panel(right, "By column", ["rarely read columns", "in a second table"]),
      ]} />
    ),
  },
  {
    id: "read", label: "One day's read", caption: "A filter on the split column lets the database leave parts unread.",
    content: (
      <Board title="One day's read" height={330} wires={branch} description="A filter on the split column has two outcomes: the one partition that can match is read, and the other days are discarded without being read." panels={[
        panel(80, "Filter", ["ride_day =", "2026-03-01"], { y: 100, nextLabel: "Read" }),
        panel(632, "One partition", ["100 of the", "300 rides"], { height: 112 }),
        panel(632, "Other days", ["discarded,", "not read"], { y: 192, height: 112 }),
      ]} />
    ),
  },
];
