// The one idea as a small drawing: count live for the dashboard, recount the closed day for the bill, correct with a version.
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
  caption: "Count live for the dashboard, recount the closed day from the raw events for the bill, and correct with a new version.",
  content: (
    <Board
      title="Count, recount, correct"
      height={224}
      description="First the stream counts each ad per minute for the dashboard, and the counts are provisional. Then, once the day has closed, the bill is recounted from the raw events. Last, anything that arrives later is a new version of the day and an adjustment line on a later invoice."
      panels={[
        panel(20, "1. Count live", ["the stream counts per ad", "and minute; provisional"], "Then"),
        panel(356, "2. Recount", ["the closed day is counted", "again from raw events"], "Then"),
        panel(692, "3. Correct", ["a late change is a new", "version and an adjustment"]),
      ]}
      wires={[
        { id: "first", points: [[308, 125], [356, 125]] },
        { id: "second", points: [[644, 125], [692, 125]] },
      ]}
    />
  ),
};
