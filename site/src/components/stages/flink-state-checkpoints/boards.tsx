// The whole idea in one picture: save, crash, rewind.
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

export const recoveryBoard: BoardDeckProps["boards"][number] = {
  id: "recovery", label: "Rewind together", caption: "Memory and input go back together. What already left the job stays out.",
  content: (
    <Board
      title="What a crash rewinds"
      height={280}
      description="A checkpoint saves the counts together with how far the input was read. After a crash, both are restored and the input after that point is read again."
      panels={[
        panel("save", 20, "Checkpoint", ["save the counts and", "how far the input", "was read"], "store", "then"),
        panel("crash", 365, "Crash", ["the machine dies;", "its working memory", "is gone"], "alert", "then"),
        panel("replay", 710, "Restore and replay", ["load the counts, read", "again from the", "saved position"], "flink"),
      ]}
      wires={[
        { id: "to-crash", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-replay", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
