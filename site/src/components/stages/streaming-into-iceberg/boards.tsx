// The whole idea in one picture: write files, commit, readers see them.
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

export const commitBoard: BoardDeckProps["boards"][number] = {
  id: "commit", label: "Files, then commit", caption: "Readers see nothing until a commit, and every commit leaves files behind.",
  content: (
    <Board
      title="How a stream becomes visible"
      height={280}
      description="A writer first writes data files. A commit swaps the table's metadata, and only then can a new reader see them."
      panels={[
        panel("write", 20, "Write files", ["the writer puts new", "rows in data files;", "readers see none"], "store", "then"),
        panel("commit", 365, "Commit", ["one swap of the", "table's metadata", "names the files"], "iceberg", "then"),
        panel("read", 710, "Readers", ["a new query reads", "one snapshot, with", "the files it names"], "person"),
      ]}
      wires={[
        { id: "to-commit", points: [[290, 157], [365, 157]], label: { text: "then", at: [327, 86] } },
        { id: "to-read", points: [[635, 157], [710, 157]], label: { text: "then", at: [672, 86] } },
      ]}
    />
  ),
};
