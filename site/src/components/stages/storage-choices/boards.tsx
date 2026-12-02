// Each need on the left leads to the shape that suits it. No arrow runs between the shapes: they are alternatives.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 300;
const height = 104;

type Row = { need: string; when: readonly [string, string]; shape: string; product: string; icon: ArchIconName; does: readonly [string, string] };

const ROWS: readonly Row[] = [
  { need: "Rules across records", when: ["Rules and questions cross", "many records."], shape: "Relational", product: "PostgreSQL", icon: "postgres", does: ["The database checks the", "rules you declare."] },
  { need: "A key you know", when: ["Every rule is a condition", "on keys you know."], shape: "Key-value", product: "Amazon DynamoDB", icon: "dynamodb", does: ["One id, one item:", "a visitor's session."] },
  { need: "One whole record", when: ["Read and changed as a whole,", "and its shape varies."], shape: "Document", product: "Amazon DocumentDB", icon: "documentdb", does: ["Each concert keeps", "its own fields."] },
  { need: "Few columns, many rows", when: ["A report over 3 years", "of ticket sales."], shape: "Analytical", product: "Snowflake standard table", icon: "snowflake", does: ["Reads the columns named,", "from a nightly copy."] },
];

function panel(id: string, x: number, y: number, title: readonly [string, string?], lines: readonly string[], icon?: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={title} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: id, x, y, width, height, content, nextLabel };
}

const top = (row: number) => 58 + row * 120;

export const shapeBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "shapes", label: "Four shapes", caption: "Start from what you ask. Each need on the left points to the shape that suits it.",
    content: (
      <Board
        title="Four needs, four shapes"
        height={538}
        description={ROWS.map((r) => `${r.need}: ${r.when.join(" ")} Use ${r.shape.toLowerCase()} storage, here ${r.product}.`).join(" ")}
        panels={ROWS.flatMap((r, i) => [
          panel(r.need, 150, top(i), [r.need], r.when, undefined, "use"),
          panel(`${r.shape}: ${r.product}`, 550, top(i), [r.shape, r.product], r.does, r.icon),
        ])}
        wires={ROWS.map((r, i) => ({ id: r.need, points: [[450, top(i) + 52], [550, top(i) + 52]] }))}
      />
    ),
  },
];
