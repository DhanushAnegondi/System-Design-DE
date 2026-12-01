// The whole idea in one picture: the lake's snapshot sets the seam, the lake answers before it and the serving store from it
// (content/claims/f4.md, the idea and the publish protocol).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 140;

function panel(id: string, x: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y: 96, width, height, content, nextLabel };
}

export const seamBoard: BoardDeckProps["boards"][number] = {
  id: "seam", label: "The lake sets the seam", caption: "Each minute is read from one side of the seam.",
  content: (
    <Board
      title="Lake, seam, serving store"
      height={280}
      description="The lake's newest snapshot carries the newest closed minute. The seam is the minute after it. The lake answers minutes before the seam at that snapshot, and the serving store answers minutes from it."
      panels={[
        panel("lake", 20, "Lake table", ["minutes before S", "read at one pinned", "snapshot of the table"], "iceberg", "sets S"),
        panel("seam", 365, "Seam S", ["the entry's minute plus 1", "taken once for each", "request, from the lake"], "api", "starts at S"),
        panel("serving", 710, "Serving store", ["minutes from S, written", "every 10 seconds, so a", "count can still rise"], "dynamodb"),
      ]}
      wires={[
        { id: "to-seam", points: [[290, 166], [365, 166]], label: { text: "sets S", at: [327, 148] } },
        { id: "to-serving", points: [[635, 166], [710, 166]], label: { text: "starts at S", at: [672, 148] } },
      ]}
    />
  ),
};
