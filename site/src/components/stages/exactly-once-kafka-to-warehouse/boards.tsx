// The one idea as a small drawing: say what is exactly once between which two points.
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

export const promises: BoardDeckProps["boards"][number] = {
  id: "promises",
  label: "Three promises",
  caption: "Name the two ends of each promise, and make the last write safe to repeat.",
  content: (
    <Board
      title="Say between which two points it is exactly once"
      height={224}
      description="First the connector loads each record into a raw table, tracked by an offset token. Then a merge writes one row per order and ignores older or repeated events. Then the report reads totals with the day's status."
      panels={[
        panel(20, "1. Kafka to raw", ["a channel keeps", "an offset token"], "Then"),
        panel(356, "2. Raw to orders", ["one row per order,", "newest version wins"], "Then"),
        panel(692, "3. Report", ["totals with the", "day's status"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
