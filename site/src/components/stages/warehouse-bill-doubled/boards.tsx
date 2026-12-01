// The one idea as a small drawing: hold with notices, find which of rate and hours moved, repair with two guards.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={122} title={[label]}>
      {lines.map((line, i) => <text key={line} x={12} y={82 + i * 20}>{line}</text>)}
    </HeaderBox>
  );
  return { id: label, label, x, y: 64, width, height: 122, nextLabel, content };
}

export const oneIdea: BoardDeckProps["boards"][number] = {
  id: "idea",
  label: "One idea",
  caption: "A bill is rate times hours, so hold with notices, find which of the two moved, then repair with two guards.",
  content: (
    <Board
      title="Hold, find rate or hours, repair twice"
      height={224}
      description="First put a monitor on Notify on each warehouse and suspend nothing. Then read the usage by service, warehouse, rate against hours, and query tag to find which of the rate and the hours moved. Last repair with a model setting and then the job command, and prove each model's credits per key."
      panels={[
        panel(20, "1. Hold", ["monitors on Notify,", "nothing suspended"], "Then"),
        panel(356, "2. Find", ["rate or hours: which", "warehouse, which query"], "Then"),
        panel(692, "3. Repair", ["two guards, then prove", "each model, not the total"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
