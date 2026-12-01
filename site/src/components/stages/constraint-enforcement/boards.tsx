// Two ideas as small panels: the two outcomes of one bad row, and the three places a rule can be checked.
// The places are alternatives and companions, not steps, so no arrow joins them (AR-8).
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

// Both outcomes leave the batch: they are the two ways to answer one bad row.
const branch = [
  { id: "fail", points: [[368, 184], [632, 120]] },
  { id: "keep", points: [[368, 184], [632, 248]] },
] as const;

export const ruleBoards: [BoardDeckProps["boards"][number], ...BoardDeckProps["boards"]] = [
  {
    id: "outcomes", label: "Two outcomes", caption: "One bad row, two honest answers: refuse everything, or keep the good rows and set the bad one aside.",
    content: (
      <Board title="Two outcomes" height={330} wires={branch} description="A batch with one bad row can be answered two ways: fail the batch so nothing lands, or quarantine the bad row with its reason while the good rows land." panels={[
        panel(80, "A batch", ["ten rows,", "some wrong"], { y: 100, nextLabel: "Choose" }),
        panel(632, "Fail it", ["nothing lands,", "fix and resend"], { height: 112 }),
        panel(632, "Quarantine", ["good rows land,", "bad rows wait"], { y: 192, height: 112 }),
      ]} />
    ),
  },
  {
    id: "places", label: "Who checks", caption: "Only the rule that lives in the table meets every writer. The other two checks still help.",
    content: (
      <Board title="Who checks" height={280} description="Three places to check a rule: in the application, which gives a friendly message; in the table, which every writer meets; and after the write, which finds what slipped through once readers may have seen it." panels={[
        panel(left, "In the app", ["a friendly", "message"]),
        panel(middle, "In the table", ["every writer", "meets it"]),
        panel(right, "After the write", ["finds what", "slipped past"]),
      ]} />
    ),
  },
];
