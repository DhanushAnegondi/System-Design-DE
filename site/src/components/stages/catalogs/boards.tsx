// The whole idea in one picture. Each arrow is a real step: a commit moves the pointer that finding reads, and the
// catalog checks permission before it returns a table's metadata (content/claims/e2.md, claims 6 and 9).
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

export const questionsBoard: BoardDeckProps["boards"][number] = {
  id: "questions", label: "Three questions", caption: "An answer to one of the three does not answer the other two.",
  content: (
    <Board
      title="Commit, find, be allowed"
      height={280}
      description="An Iceberg commit moves one table's pointer to a new version. The Glue catalog answers where the table is, from that pointer. Before it returns the table's metadata, Lake Formation permissions are checked."
      panels={[
        panel("commit", 20, "Commit", ["one table's pointer", "moves from one version", "to the next"], "iceberg", "pointer"),
        panel("find", 365, "Find it", ["the catalog names the", "table and points to its", "current metadata"], "glue", "permission"),
        panel("allow", 710, "Be allowed", ["may you see the entry,", "and may you read the", "files behind it"], "lake-formation"),
      ]}
      wires={[
        { id: "to-find", points: [[290, 166], [365, 166]], label: { text: "pointer", at: [327, 148] } },
        { id: "to-allow", points: [[635, 166], [710, 166]], label: { text: "permission", at: [672, 148] } },
      ]}
    />
  ),
};
