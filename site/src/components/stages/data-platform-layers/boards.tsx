// The whole idea in one picture: the orchestrator starts, compute writes, the commit changes the table.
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

export const layersBoard: BoardDeckProps["boards"][number] = {
  id: "layers", label: "Who changes the table", caption: "A written file and a green task change nothing readers see.",
  content: (
    <Board
      title="From a started job to a changed table"
      height={280}
      description="The orchestrator decides when work starts and records how it ended. Compute reads the input and writes new files, which readers do not see yet. The commit moves the catalog pointer, and only then is the table changed."
      panels={[
        panel("orchestrator", 20, "Orchestrator", ["decides when work", "starts, and records", "how it ended"], "job", "starts"),
        panel("compute", 365, "Compute", ["reads the input and", "writes new files that", "readers do not see"], "function", "commits"),
        panel("commit", 710, "Commit", ["the catalog pointer", "moves to the new", "table state"], "database"),
      ]}
      wires={[
        { id: "to-compute", points: [[290, 157], [365, 157]], label: { text: "starts", at: [327, 86] } },
        { id: "to-commit", points: [[635, 157], [710, 157]], label: { text: "commits", at: [672, 86] } },
      ]}
    />
  ),
};
