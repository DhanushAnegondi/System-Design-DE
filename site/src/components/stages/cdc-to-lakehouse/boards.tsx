// The whole idea in one picture: change rows only grow, one task applies each by position, and readers take the tables
// (content/claims/f3.md, the idea and the publish protocol).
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

export const applyBoard: BoardDeckProps["boards"][number] = {
  id: "apply", label: "Change log, apply, read", caption: "Each key's changes are applied by position.",
  content: (
    <Board
      title="Append, apply, read"
      height={280}
      description="The loader only appends change rows. One task applies each row by position in one transaction. Readers take the current and history tables, never the stream or the change log."
      panels={[
        panel("log", 20, "Change log", ["the loader appends one", "change row per change", "and never updates one"], "snowflake", "stream"),
        panel("apply", 365, "Apply", ["a row counts only if its", "position is higher, in", "one transaction"], "snowflake", "tables"),
        panel("read", 710, "Read", ["rides_current for now,", "rides_history for every", "version, never the stream"], "snowflake"),
      ]}
      wires={[
        { id: "to-apply", points: [[290, 166], [365, 166]], label: { text: "stream", at: [327, 148] } },
        { id: "to-read", points: [[635, 166], [710, 166]], label: { text: "tables", at: [672, 148] } },
      ]}
    />
  ),
};
