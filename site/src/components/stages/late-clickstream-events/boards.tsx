// The one idea as a small drawing: what one hour's published number goes through over time.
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

export const oneHour: BoardDeckProps["boards"][number] = {
  id: "hour",
  label: "One hour",
  caption: "One hour over time: a live number first, then a final one, reopened by anything that arrives later.",
  content: (
    <Board
      title="Publish early, repair, say how complete"
      height={224}
      description="First the hour shows a provisional live count. Then a close job recounts the stored views and marks the number final. A later change turns it provisional again until the next close."
      panels={[
        panel(20, "1. Provisional", ["a live count,", "minutes after"], "Then"),
        panel(356, "2. Final", ["a recount of the", "stored views"], "Then"),
        panel(692, "3. Reopened", ["a late view makes", "it provisional"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
