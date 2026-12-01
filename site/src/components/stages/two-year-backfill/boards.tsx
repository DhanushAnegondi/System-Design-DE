// The one idea as a small drawing: three phases, one after another.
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

export const phases: BoardDeckProps["boards"][number] = {
  id: "phases",
  label: "Three phases",
  caption: "One phase at a time. Finance reads the old table until the switch.",
  content: (
    <Board
      title="Build aside, then switch"
      height={224}
      description="First a bulk copy fills a new table. Then kept batches are replayed into it. Then, after a comparison with the source, the finance view is pointed at the new table."
      panels={[
        panel(20, "1. Bulk copy", ["history goes into", "a new table"], "Then"),
        panel(356, "2. Replay", ["newer changes,", "oldest first"], "Then"),
        panel(692, "3. Switch", ["compare, then point", "the view at it"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
