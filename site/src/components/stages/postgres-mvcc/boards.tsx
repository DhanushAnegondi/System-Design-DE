// The whole idea in one picture, before any term: one change, two versions, one reader who waits for nobody.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import { SIMULATED } from "@/components/proto/readouts/simulated";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 270;
const height = 122;

// One box for the row: two boxes for its versions drew an arrow from one into the other on a phone.
function panel(id: string, x: number, title: string, lines: readonly string[], icon: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y: 96, width, height, content, nextLabel };
}

export const versionsBoard: BoardDeckProps["boards"][number] = {
  id: "versions", label: "One row", caption: "The change goes into a new version, so the report can keep reading the old one.",
  content: (
    <Board
      title="One row, two versions"
      height={280}
      footnote={SIMULATED}
      description="The refund job adds 30 to rider r7. PostgreSQL keeps the old version, credit 100, and adds a new version, credit 130. Until the refund commits, the finance report still reads 100."
      panels={[
        panel("refund", 20, "Refund job", ["adds 30 to rider r7", "has not committed yet"], "job", "adds a version"),
        panel("row", 365, "Row for rider r7", ["old version: credit 100", "new version: credit 130", "both are kept"], "postgres", "report reads the old one"),
        panel("report", 710, "Finance report", ["reads credit 100", "and does not wait"], "job"),
      ]}
      wires={[
        { id: "writes", points: [[290, 157], [365, 157]] },
        { id: "reads", points: [[635, 157], [710, 157]] },
      ]}
    />
  ),
};
