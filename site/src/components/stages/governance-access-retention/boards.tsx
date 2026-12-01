// The whole idea in one picture: three questions, each answered by a different layer
// (content/claims/e5.md, "The one idea"). Each arrow is a real step: who may decides what a job can do, and what it does is logged.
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
  id: "questions", label: "Three questions", caption: "A delete hides a row at once. Each layer that kept a copy has its own clock.",
  content: (
    <Board
      title="Who may, who did, how long it stays"
      height={280}
      description="Grants to a role decide who may read or change rider data. The audit log records what a role did. Each layer that kept a copy, such as old snapshots, old file versions and raw files, has its own retention clock."
      panels={[
        panel("may", 20, "Who may", ["a role per job, with", "only what its task", "needs"], "secret", "acts"),
        panel("did", 365, "Who did", ["a log of each read,", "naming the role that", "read"], "s3", "copies"),
        panel("stays", 710, "How long it stays", ["each layer that kept a", "copy lets go on its", "own clock"], "iceberg"),
      ]}
      wires={[
        { id: "to-did", points: [[290, 166], [365, 166]], label: { text: "acts", at: [327, 148] } },
        { id: "to-stays", points: [[635, 166], [710, 166]], label: { text: "copies", at: [672, 148] } },
      ]}
    />
  ),
};

