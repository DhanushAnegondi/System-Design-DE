// The one idea as a small drawing: hide in the first copy, wait for a clock in every other, prove each with a check.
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
  caption: "Hide the rider in the app database at once, let every other copy run its clock, and prove each copy with a check.",
  content: (
    <Board
      title="Hide, wait, prove"
      height={224}
      description="First the rider is hidden in the app database, where the delete is immediate. Then every other copy deletes by id or waits for its own clock to end. Last, one check per copy looks for the id, and the request is complete only when every copy has passed."
      panels={[
        panel(20, "1. Hide", ["delete in the app database;", "the row is hidden at commit"], "Then"),
        panel(356, "2. Wait", ["every other copy deletes by id", "or waits for its clock to end"], "Then"),
        panel(692, "3. Prove", ["one check per copy by id;", "complete when all have passed"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
