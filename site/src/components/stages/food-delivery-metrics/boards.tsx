// The one idea as a small drawing: define once, compute twice, reconcile by cause.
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
  caption: "Both paths use one set of definitions, and every difference between them is explained by a counted cause.",
  content: (
    <Board
      title="Define, compute, reconcile"
      height={224}
      description="First each metric has one definition, kept once. Then the live path computes it from events within a minute and the daily path computes it from the database's rows once a day. Last, the daily path wins a finished day, and each gap between the two is explained by counted causes."
      panels={[
        panel(20, "1. Define once", ["one rule for each metric,", "kept once, in version control"], "Then"),
        panel(356, "2. Compute twice", ["live from events in a minute,", "daily from rows once a day"], "Then"),
        panel(692, "3. Reconcile", ["the daily path wins a day;", "each gap has a counted cause"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
