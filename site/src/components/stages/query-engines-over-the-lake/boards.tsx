// The whole idea in one picture: one writer, one table, separate compute. A straight chain, so the stacked phone view
// never draws an arrow from one engine to the other.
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

export const splitBoard: BoardDeckProps["boards"][number] = {
  id: "split", label: "Share the table, split the compute", caption: "One writer publishes; each reader brings its own compute.",
  content: (
    <Board
      title="One table, two pools of compute"
      height={280}
      description="One Spark job writes the table. A warehouse answers the dashboard's short queries and an Athena workgroup runs the long scan, each with its own compute, both reading the same table."
      panels={[
        panel("writer", 20, "Spark job", ["the only writer of", "the rides table"], "spark", "writes"),
        panel("table", 365, "Shared table", ["files in object", "storage, and its", "catalog entry"], "iceberg", "read by"),
        panel("compute", 710, "Separate compute", ["Warehouse: short", "dashboard queries", "Workgroup: long scan"], "service"),
      ]}
      wires={[
        { id: "to-table", points: [[290, 157], [365, 157]], label: { text: "writes", at: [327, 86] } },
        { id: "to-compute", points: [[635, 157], [710, 157]], label: { text: "read by", at: [672, 86] } },
      ]}
    />
  ),
};
