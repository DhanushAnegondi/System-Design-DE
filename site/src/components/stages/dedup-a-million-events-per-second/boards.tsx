import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";

const width = 288;

function panel(x: number, label: string, lines: readonly string[], nextLabel?: string): BoardProps["panels"][number] {
  return {
    id: label, label, x, y: 64, width, height: 122, nextLabel,
    content: (
      <HeaderBox width={width} height={122} title={[label]}>
        {lines.map((line, i) => <text key={line} x={12} y={82 + i * 20}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

export const oneIdea: BoardDeckProps["boards"][number] = {
  id: "idea",
  label: "One idea",
  caption: "Drop recent retries in the stream. Let a durable keyed write decide which events count.",
  content: (
    <Board
      title="Keep one count per event ID"
      height={224}
      description="Keep the event ID across retries, suppress recent repeats in keyed state, and write by event ID at the sink."
      panels={[
        panel(20, "Keep the original ID", ["Create it before sending", "and reuse it on every retry"], "Route by ID"),
        panel(356, "Check recent IDs", ["An exact entry blocks", "the repeat until it expires"], "Forward misses"),
        panel(692, "Commit by ID", ["An older repeat can arrive", "but its row already exists"]),
      ]}
      wires={[
        { id: "route", points: [[308, 125], [356, 125]] },
        { id: "commit", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
