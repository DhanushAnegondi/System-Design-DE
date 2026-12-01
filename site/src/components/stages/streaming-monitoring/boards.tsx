// The whole idea in one picture: three places to read, four questions, four numbers.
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

export const questionsBoard: BoardDeckProps["boards"][number] = {
  id: "questions", label: "Four questions", caption: "Four questions, four numbers: a green one says nothing about the other three.",
  content: (
    <Board
      title="Where each number is read"
      height={280}
      description="The topic shows whether input is waiting. The job shows how far behind event time is and how much it remembers. Its checkpoints show whether it can recover."
      panels={[
        panel("input", 20, "Input", ["records written but", "not yet read:", "is input waiting?"], "kafka", "read by"),
        panel("job", 365, "Job", ["how far behind event", "time is, and how much", "the job remembers"], "flink", "saves to"),
        panel("checkpoints", 710, "Checkpoints", ["saved copies that let", "the job recover:", "can it recover?"], "store"),
      ]}
      wires={[
        { id: "to-job", points: [[290, 157], [365, 157]], label: { text: "read by", at: [327, 86] } },
        { id: "to-checkpoints", points: [[635, 157], [710, 157]], label: { text: "saves to", at: [672, 86] } },
      ]}
    />
  ),
};
