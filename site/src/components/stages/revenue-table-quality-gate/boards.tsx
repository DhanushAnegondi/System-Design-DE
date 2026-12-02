// The one idea as a small drawing: check money against what billing charged, and let the publish refuse the rest.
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
  caption: "Compare the lines with what billing charged, then publish only through a statement that checks the six results.",
  content: (
    <Board
      title="Compare, gate, publish"
      height={224}
      description="First an attempt builds the day into staging. Then a gate compares it with billing's manifest and control total and writes six results. Last, one publish statement changes the revenue table only when all six results are zero."
      panels={[
        panel(20, "1. Compare", ["staging against billing's", "manifest and control total"], "Then"),
        panel(356, "2. Gate", ["six results, each a", "count of failing items"], "Then"),
        panel(692, "3. Publish", ["one statement, only if", "all six are zero"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
