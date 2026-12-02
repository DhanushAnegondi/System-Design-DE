// The one idea as a small drawing: both sides read one closed batch, the compare proves them equal, the pointer moves readers in one step.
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
  caption: "Run both sides on one batch, prove them equal, then move the readers with one pointer.",
  content: (
    <Board
      title="Run, prove, move"
      height={224}
      description="First both the old and the new side read one closed batch every night. Then a compare reads each side once and says whether the night is equal. Last one guarded pointer moves the dashboards to the new side, and moves them back while the old side is warm."
      panels={[
        panel(20, "1. Run both", ["both sides read one", "closed batch each night"], "Then"),
        panel(356, "2. Prove", ["a compare reads each side", "once and checks the night"], "Then"),
        panel(692, "3. Move", ["one guarded pointer moves", "readers, and back"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
