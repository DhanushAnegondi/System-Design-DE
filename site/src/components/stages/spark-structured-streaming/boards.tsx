// The map of the page in one picture: what happens around each micro-batch.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 122;

function panel(id: string, x: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y: 96, width, height, content, nextLabel };
}

export const batchBoard: BoardDeckProps["boards"][number] = {
  id: "batch", label: "One micro-batch", caption: "A crash before the last box means the batch can run again.",
  content: (
    <Board
      title="One micro-batch, three moments"
      height={280}
      description="The query records which offsets the batch holds, processes them and writes the rows, and only then marks the batch complete."
      panels={[
        panel("record", 20, "Record offsets", ["which events this", "batch holds, saved", "in the checkpoint"], "store", "then"),
        panel("write", 365, "Run and write", ["our function writes", "the rows to the", "database"], "spark", "then"),
        panel("complete", 710, "Mark complete", ["the checkpoint notes", "that this batch", "is finished"], "store"),
      ]}
      wires={[
        { id: "to-write", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-complete", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
