// The one idea as a small drawing: land small files each minute, close and compact each day, keep by age and then delete.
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
  caption: "Land small files each minute, close and compact each day, then delete by day and expire the snapshots.",
  content: (
    <Board
      title="Land, close, keep"
      height={224}
      description="First the sink commits every 60 seconds, so the table collects many small files. Then, once every host's count has landed, the day is final and a nightly compaction merges its files. Last, the day is hot, then warm, then deleted whole, and expiry frees its files."
      panels={[
        panel(20, "1. Land files", ["the sink commits each", "minute; the files are small"], "Then"),
        panel(356, "2. Close and compact", ["a checked day is final;", "compaction merges its files"], "Then"),
        panel(692, "3. Keep, then delete", ["hot, warm, then deleted;", "expiry frees the files"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
