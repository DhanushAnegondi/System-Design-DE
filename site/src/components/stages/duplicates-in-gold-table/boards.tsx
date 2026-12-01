// The one idea as a small drawing: count copies per key, find the step where one row becomes two, rebuild from the
// layer that still has one.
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
  caption: "Count copies per key in each table, find the step where one row becomes two, rebuild from the table that still has one.",
  content: (
    <Board
      title="Count, find the boundary, rebuild"
      height={224}
      description="First count the rows per key in every table, from the source side down. The first step whose input has one row per key and whose output has more is the boundary. Fix that step, then rebuild only the bad keys from the table before it."
      panels={[
        panel(20, "1. Count", ["copies per key in", "every table"], "Then"),
        panel(356, "2. Find", ["the step where one", "row becomes two"], "Then"),
        panel(692, "3. Rebuild", ["the bad keys, from", "the layer with one"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
