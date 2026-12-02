// Overlap with two ranges, before the page says depth or overlap factor (PQ-8). One filter, two boxes it cannot rule out.
import { Board, HeaderBox, type BoardDeckProps, type BoardProps } from "@/components/boards";
import type { ArchIconName } from "@/components/icons/brand-icon";

const width = 300;
const height = 104;

function panel(id: string, x: number, y: number, title: string, lines: readonly string[], icon?: ArchIconName, nextLabel?: string): BoardProps["panels"][number] {
  const content = (
    <HeaderBox width={width} height={height} title={[title]} icon={icon}>
      {lines.map((line, i) => <text key={line} x={14} y={73 + i * 18}>{line}</text>)}
    </HeaderBox>
  );
  return { id, label: `${title}. ${lines.join(" ")}`, x, y, width, height, content, nextLabel };
}

export const overlapBoards: [BoardDeckProps["boards"][number]] = [
  {
    id: "overlap", label: "Overlap", caption: "Two ranges that cover the same value both stay candidates.",
    content: (
      <Board
        title="Why a filter may read two"
        height={320}
        description="A filter on rider 45. Micro-partition A holds riders 1 to 50 and micro-partition B holds riders 40 to 90. Both ranges cover rider 45, so neither can be ruled out and both stay candidates."
        panels={[
          panel("filter", 90, 120, "The filter asks", ["rider 45"], undefined, "keeps both"),
          panel("a", 610, 58, "Micro-partition A", ["riders 1 to 50", "45 is in range"], "snowflake"),
          panel("b", 610, 186, "Micro-partition B", ["riders 40 to 90", "45 is in range"], "snowflake"),
        ]}
        wires={[
          { id: "to-a", points: [[390, 172], [610, 110]] },
          { id: "to-b", points: [[390, 172], [610, 238]] },
        ]}
      />
    ),
  },
];
