// One idea as a small flow: the plan is chosen from estimates, then may be revised from measured sizes.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 270;
const [left, middle, right] = [10, 365, 720];

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={168} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={80 + i * 22}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 168, nextLabel, content };
}

const flow = [
  { id: "start", points: [[280, 148], [365, 148]] },
  { id: "measure", points: [[635, 148], [720, 148]] },
] as const;

export const joinBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "plan", label: "Plan can change", caption: "The plan you read before the run is a first choice, not a promise.",
    content: (
      <Board title="Plan can change" height={280} wires={flow} description="Spark estimates the table sizes and picks a join. While the query runs, adaptive execution measures the real sizes and may revise the plan." panels={[
        panel(left, "Before the run", ["Spark estimates", "table sizes and", "picks a join"], "Run"),
        panel(middle, "While it runs", ["adaptive execution", "measures what the", "shuffle produced"], "Revise"),
        panel(right, "Final plan", ["may use another", "join, or other", "slices"]),
      ]} />
    ),
  },
];
