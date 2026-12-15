// What names the current table in each format (content/claims/a5.md claim 6). The three are alternatives, so each
// column has its own wire and none runs between columns (AR-8).
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 288;
const COLUMNS = [20, 356, 692];

type Panel = BoardProps["panels"][number];

function box(x: number, y: number, height: number, id: string, title: string, lines: readonly string[], icon?: ArchIconName, nextLabel?: string): Panel {
  return {
    id, label: title, x, y, width, height, nextLabel,
    content: (
      <HeaderBox width={width} height={height} title={[title]} icon={icon}>
        {lines.map((line, i) => <text key={line} x={12} y={76 + i * 19}>{line}</text>)}
      </HeaderBox>
    ),
  };
}

const FORMATS = [
  { icon: "iceberg", name: "Iceberg", lines: ["a catalog points to the", "table's current metadata;", "a commit swaps that pointer"], arrow: "leads to" },
  { icon: "delta", name: "Delta Lake", lines: ["a numbered log beside the", "data; readers need no", "separate metastore"], arrow: "lists" },
  { icon: "hudi", name: "Hudi", lines: ["a timeline of actions,", "kept with the table"], arrow: "tracks" },
] as const;

const panels = FORMATS.flatMap(({ icon, name, lines, arrow }, i) => [
  box(COLUMNS[i], 64, 130, name, name, lines, icon, arrow),
  box(COLUMNS[i], 252, 90, `${name}-files`, `${name} data files`, ["usually Parquet"]),
]);

const wires = FORMATS.map(({ name, arrow }, i) => {
  const x = COLUMNS[i] + width / 2;
  return { id: name, points: [[x, 194], [x, 252]] as const, label: { text: arrow, at: [x + 12, 226] as const, anchor: "start" as const } };
});

export const namesBoard: BoardDeckProps["boards"][number] = {
  id: "names",
  label: "What names the table",
  caption: "Each format keeps its own answer to one question: which files are the table right now?",
  content: (
    <Board
      title="What names the current table"
      height={366}
      description="Iceberg: a catalog points to the table's current metadata, and a commit swaps that pointer. Delta Lake: by default, a numbered log beside the data, readable without a separate metastore. Hudi: a timeline of actions kept with the table. Under each, the data files, usually Parquet."
      panels={panels}
      wires={wires}
    />
  ),
};
