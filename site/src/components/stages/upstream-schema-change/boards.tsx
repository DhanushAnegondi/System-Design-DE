// The one idea as a small drawing: hold at the bad offset, move past a record only when it is applied or parked,
// prove that every offset was seen.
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
  caption: "Hold at the bad offset, move past a record only when it is applied or parked, then prove every offset was seen.",
  content: (
    <Board
      title="Hold, apply or park, prove"
      height={224}
      description="First stay at the offset of the record the loader cannot read and raise retention. Then move past each record only after it is applied or safely parked, never by skipping it. Last, check that the seen offsets equal the end offset minus the first stuck offset."
      panels={[
        panel(20, "1. Hold", ["stay at the bad offset", "and raise retention"], "Then"),
        panel(356, "2. Move on", ["past a record only when", "it is applied or parked"], "Then"),
        panel(692, "3. Prove", ["seen offsets equal", "end minus start"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
