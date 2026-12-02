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

// Both outcomes leave the question, so nothing is drawn out of the skipped file.
const branch = [
  { id: "open", points: [[368, 184], [632, 120]] },
  { id: "skip", points: [[368, 184], [632, 248]] },
] as const;

export const orderBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "orders", label: "Wide or narrow", caption: "The same first file in three orders: the narrower its range, the more filters can rule it out.",
    content: (
      <Board title="Wide or narrow" height={280} description="The first of six files under three alternative orders. As the rides arrived it spans riders r001 to r050 on one day. Sorted by rider it spans r001 to r009 across all three days. Sorted by day then rider it spans r001 to r025 on one day." panels={[
        panel(left, "As they arrived", ["riders r001 to r050", "day 03-01"]),
        panel(middle, "By rider", ["riders r001 to r009", "days 03-01 to 03-03"]),
        panel(right, "Day, then rider", ["riders r001 to r025", "day 03-01"]),
      ]} />
    ),
  },
  {
    id: "skip", label: "How a file is skipped", caption: "The engine compares your value with each file's smallest and largest, before opening anything.",
    content: (
      <Board title="How a file is skipped" height={330} wires={branch} description="One question about one file has two outcomes: if the value lies inside the file's range the file is opened, and may still hold no match; if it lies outside, the file is skipped." panels={[
        panel(80, "One file's range", ["is r007 between", "r001 and r009?"], { y: 100, nextLabel: "Compare" }),
        panel(632, "Inside: open", ["it may still", "hold no match"], { height: 112 }),
        panel(632, "Outside: skip", ["the file is", "never opened"], { y: 192, height: 112 }),
      ]} />
    ),
  },
];
